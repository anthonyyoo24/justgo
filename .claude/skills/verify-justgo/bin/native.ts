import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { reverse } from 'node:dns/promises';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import {
  journeyAppUrl,
  journeyEnvironment,
} from '../../../../e2e/support/environment';
import { instanceState } from './slots';

// Builds the iOS simulator app and drives it with AXe on a disposable
// simulator. The app loads JavaScript from the native Metro that
// `bin/verify serve --native` owns, so the journey seam pins it to the
// loopback fixture API. See ../SKILL.md, "Native".

const root = process.cwd();
const developerDir = '/Applications/Xcode.app/Contents/Developer';
const buildDir = path.join(root, '.local/verify-justgo/native-build');
const appPath = path.join(
  buildDir,
  'DerivedData/Build/Products/Debug-iphonesimulator/JustGO.app',
);
const bundleId = 'dev.justgo.foundation';
// CocoaPods fails on a non-UTF-8 locale, which non-interactive shells can have.
const xcode = {
  ...process.env,
  DEVELOPER_DIR: developerDir,
  LANG: 'en_US.UTF-8',
};

function run(command: string, args: string[], options: { cwd?: string } = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? root,
    stdio: 'inherit',
    env: xcode,
  });
  if (result.status !== 0)
    throw new Error(`${command} ${args.join(' ')} failed`);
}

function build() {
  // The default app config is the fixture-safe identity: development bundle
  // ID, Apple sign-in only, no iCloud, no Google client and no Sentry upload.
  const mobile = path.join(root, 'apps/mobile');
  const environment: NodeJS.ProcessEnv = {
    ...xcode,
    CI: '1',
    EXPO_NO_DOTENV: '1',
  };
  delete environment.EAS_BUILD_PROFILE;
  for (const name of Object.keys(environment))
    if (name.startsWith('EXPO_PUBLIC_')) delete environment[name];
  const prebuild = spawnSync(
    'pnpm',
    [
      'exec',
      'expo',
      'prebuild',
      '--platform',
      'ios',
      '--clean',
      '--no-install',
    ],
    { cwd: mobile, stdio: 'inherit', env: environment },
  );
  if (prebuild.status !== 0) throw new Error('expo prebuild failed');
  run('pod', ['install'], { cwd: path.join(mobile, 'ios') });
  mkdirSync(buildDir, { recursive: true });
  // Ad-hoc signing gives the simulator app a Keychain; an unsigned app fails
  // Keychain calls.
  run(
    'xcodebuild',
    [
      '-workspace',
      'JustGO.xcworkspace',
      '-scheme',
      'JustGO',
      '-configuration',
      'Debug',
      '-sdk',
      'iphonesimulator',
      '-destination',
      'generic/platform=iOS Simulator',
      '-derivedDataPath',
      path.join(buildDir, 'DerivedData'),
      'CODE_SIGN_IDENTITY=-',
      'CODE_SIGN_STYLE=Manual',
      'DEVELOPMENT_TEAM=',
      'PROVISIONING_PROFILE_SPECIFIER=',
      '-quiet',
      'build',
    ],
    { cwd: path.join(mobile, 'ios') },
  );
  console.info(`Built ${path.relative(root, appPath)}`);
}

type Node = {
  AXLabel?: string | null;
  AXValue?: string | null;
  AXUniqueId?: string | null;
  type?: string;
  children?: Node[];
};
type Selector = { label?: string; id?: string; type?: string };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

class Simulator {
  constructor(readonly udid: string) {}

  static create(name: string) {
    const udid = execFileSync(
      'xcrun',
      [
        'simctl',
        'create',
        name,
        'com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro',
      ],
      { env: xcode, encoding: 'utf8' },
    ).trim();
    return new Simulator(udid);
  }

  simctl(...args: string[]) {
    return execFileSync('xcrun', ['simctl', ...args], {
      env: xcode,
      encoding: 'utf8',
    });
  }

  axe(...args: string[]) {
    return execFileSync('axe', [...args, '--udid', this.udid], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  }

  /** Shut down if booted. A shut-down device makes simctl fail, which is fine. */
  shutdown() {
    spawnSync('xcrun', ['simctl', 'shutdown', this.udid], {
      env: xcode,
      stdio: 'ignore',
    });
  }

  /** A clean phone for one case: no app data, defaults or Keychain items. */
  fresh() {
    this.shutdown();
    this.simctl('erase', this.udid);
    this.simctl('boot', this.udid);
    this.simctl('bootstatus', this.udid, '-b');
    this.simctl('install', this.udid, appPath);
  }

  tree(): Node[] {
    const parsed = JSON.parse(this.axe('describe-ui')) as Node | Node[];
    return Array.isArray(parsed) ? parsed : [parsed];
  }

  find(selector: Selector, nodes = this.tree()): Node | undefined {
    for (const node of nodes) {
      if (
        (!selector.label || node.AXLabel === selector.label) &&
        (!selector.id || node.AXUniqueId === selector.id) &&
        (!selector.type || node.type === selector.type)
      )
        return node;
      const found = this.find(selector, node.children ?? []);
      if (found) return found;
    }
    return undefined;
  }

  async waitFor(selector: Selector, timeout = 20_000) {
    const deadline = Date.now() + timeout;
    for (;;) {
      const node = this.find(selector);
      if (node) return node;
      if (Date.now() > deadline)
        throw new Error(`Timed out waiting for ${JSON.stringify(selector)}`);
      await sleep(500);
    }
  }

  tapOnce(selector: Selector) {
    const args = ['tap'];
    if (selector.id) args.push('--id', selector.id);
    if (selector.label) args.push('--label', selector.label);
    if (selector.type) args.push('--element-type', selector.type);
    this.axe(...args);
  }

  /** Tap, then wait for the next screen. A tap during a transition can be lost. */
  async tap(selector: Selector, then?: Selector) {
    await this.waitFor(selector);
    for (let attempt = 0; ; attempt += 1) {
      try {
        // A target that moves or leaves mid-transition fails the tap.
        this.tapOnce(selector);
        if (!then) return;
        return await this.waitFor(then, 5_000);
      } catch (error) {
        if (attempt === 3) throw error;
        if (!then) await this.waitFor(selector);
      }
    }
  }

  type(text: string) {
    this.axe('type', text);
  }

  /** Open the development client on the served Metro and close its first-run menu. */
  async open() {
    const url = `exp+justgo://expo-development-client/?url=${encodeURIComponent(journeyAppUrl)}`;
    this.simctl('openurl', this.udid, url);
    const deadline = Date.now() + 120_000;
    let last: unknown;
    while (Date.now() < deadline) {
      // The sheet and the menu can close between reading the tree and the
      // tap, so a failed tap only means the next pass reads again.
      try {
        const nodes = this.tree();
        if (this.find({ label: 'Open', type: 'Button' }, nodes))
          this.tapOnce({ label: 'Open', type: 'Button' });
        else if (this.find({ id: 'xmark', type: 'Button' }, nodes))
          this.tapOnce({ id: 'xmark', type: 'Button' });
        else if (this.find({ id: 'native-startup-surface' }, nodes)) {
          await sleep(1_000);
          if (!this.find({ id: 'xmark', type: 'Button' })) return;
        }
      } catch (error) {
        last = error;
      }
      await sleep(1_000);
    }
    throw new Error(
      `The development client did not open the app${last instanceof Error ? `: ${last.message}` : ''}`,
    );
  }

  async relaunch() {
    this.simctl('terminate', this.udid, bundleId);
    await this.open();
  }

  appPid() {
    const line = this.simctl('spawn', this.udid, 'launchctl', 'list')
      .split('\n')
      .find((entry) => entry.includes(`UIKitApplication:${bundleId}`));
    const pid = Number(line?.split(/\s+/)[0]);
    return Number.isInteger(pid) && pid > 0 ? pid : undefined;
  }

  delete() {
    this.shutdown();
    this.simctl('delete', this.udid);
  }
}

/**
 * The app's open TCP peers as `address port`. Sampling misses connections
 * that close between samples.
 */
function peers(pid: number | undefined) {
  if (!pid) return [];
  const result = spawnSync(
    'lsof',
    ['-nP', '-a', '-p', String(pid), '-iTCP', '-sTCP:ESTABLISHED,SYN_SENT'],
    { encoding: 'utf8' },
  );
  // The remote end follows `->`: `127.0.0.1:8082` or `[2607:f8b0::64]:443`.
  return [...result.stdout.matchAll(/->(?:\[([^\]]+)\]|([^\s:]+)):(\d+)/g)].map(
    (match) => `${match[1] ?? match[2]} ${match[3]}`,
  );
}

// NetInfo's default iOS reachability probe, clients3.google.com, which the
// app contacts on every launch (#608). Google rotates its addresses and the
// app resolves them apart from Node, so the probe is recognized as a Google
// frontend (`*.1e100.net`) on 443. That also covers any other Google HTTPS
// call, so the bundle check in doctor and a reading of the peers still
// matter. Remove this when #608 stops the probe.
async function isReachabilityProbe(peer: string) {
  const [address, port] = peer.split(' ');
  if (port !== '443') return false;
  try {
    const names = await reverse(address!);
    return (
      names.length > 0 && names.every((name) => name.endsWith('.1e100.net'))
    );
  } catch {
    return false;
  }
}

type Context = {
  sim: Simulator;
  db: pg.Pool;
  capture: (step: string) => Promise<void>;
  sample: () => Promise<void>;
};

const loopback = new Set(['127.0.0.1', '::1', 'localhost']);

async function sessions(db: pg.Pool) {
  return (
    await db.query<{ id: string; user_id: string; revoked: boolean }>(
      'select id, user_id, revoked_at is not null as revoked from justgo.managed_auth_sessions',
    )
  ).rows;
}

async function signInApple({ sim, db }: Context) {
  const before = new Set((await sessions(db)).map(({ id }) => id));
  await sim.tap(
    { label: 'Sign in with Apple', type: 'Button' },
    { label: "I'll do it, accept challenge", type: 'Button' },
  );
  const created = (await sessions(db)).filter(({ id }) => !before.has(id));
  if (created.length !== 1) throw new Error('Expected one new session');
  return created[0]!;
}

async function openAccount(sim: Simulator) {
  await sim.tap({ label: 'Open Settings' }, { label: 'Account', type: 'Link' });
  await sim.tap(
    { label: 'Account', type: 'Link' },
    { label: 'Apple', type: 'CheckBox' },
  );
}

function switches(sim: Simulator) {
  const nodes = sim.tree();
  const value = (label: string) =>
    sim.find({ label, type: 'CheckBox' }, nodes)?.AXValue ?? null;
  return { apple: value('Apple'), google: value('Google') };
}

const cases: Record<string, (context: Context) => Promise<object>> = {
  async welcome({ sim, db, capture }) {
    const users = async () =>
      (
        await db.query<{ n: number }>(
          'select count(*)::int as n from justgo.users',
        )
      ).rows[0]!.n;
    const before = await users();
    await sim.waitFor({ label: 'Sign in with Apple', type: 'Button' });
    await sim.waitFor({ label: 'Sign in with Google', type: 'Button' });
    await capture('01-welcome');
    await sim.tap(
      { label: 'Continue', type: 'Button' },
      { label: 'Terms & Privacy' },
    );
    await capture('02-terms');
    await sim.tap(
      { label: 'Continue', type: 'Button' },
      { label: "I'll do it, accept challenge", type: 'Button' },
    );
    await capture('03-deck');
    await sim.relaunch();
    await sim.waitFor({
      label: "I'll do it, accept challenge",
      type: 'Button',
    });
    const after = await users();
    if (after !== before) throw new Error('Guest entry created an account');
    return {
      entryPoint: 'Welcome > Continue > Terms & Privacy > Continue > relaunch',
      usersBefore: before,
      usersAfter: after,
      deckAfterRelaunch: true,
    };
  },

  async account(context) {
    const { sim, db, capture } = context;
    const source = await signInApple(context);
    await sim.relaunch();
    await sim.waitFor({
      label: "I'll do it, accept challenge",
      type: 'Button',
    });
    const afterRelaunch = (await sessions(db)).filter(
      ({ user_id }) => user_id === source.user_id,
    );
    await openAccount(sim);
    const signedIn = switches(sim);
    await capture('01-account-apple');
    await sim.tap(
      { label: 'Google', type: 'CheckBox' },
      { label: 'Sign in with Google', type: 'Button' },
    );
    await capture('02-switch-sign-in');
    await sim.tap(
      { label: 'Sign in with Google', type: 'Button' },
      { label: "I'll do it, accept challenge", type: 'Button' },
    );
    await openAccount(sim);
    const switched = switches(sim);
    await capture('03-account-google');
    const afterSwitch = (await sessions(db)).filter(
      ({ user_id }) => user_id === source.user_id,
    );
    await sim.tap({ label: 'Google', type: 'CheckBox' }, { label: 'Log out?' });
    await capture('04-logout-dialog');
    await sim.tap({ label: 'Log out', type: 'Button' });
    for (let waited = 0; switches(sim).google !== '0'; waited += 500) {
      if (waited > 10_000) throw new Error('Logout did not finish');
      await sleep(500);
    }
    const signedOut = switches(sim);
    await capture('05-signed-out');
    await sim.relaunch();
    await openAccount(sim);
    const signedOutAfterRelaunch = switches(sim);
    const final = (await sessions(db)).filter(
      ({ user_id }) => user_id === source.user_id,
    );
    const proof = {
      entryPoint:
        'Welcome > Sign in with Apple > relaunch > Settings > Account > Google > Sign in with Google > Account > Google > Log out > relaunch',
      sessionKeptAcrossRelaunch:
        afterRelaunch.length === 1 && !afterRelaunch[0]!.revoked,
      signedIn,
      switched,
      sourceRevokedAfterSwitch:
        afterSwitch.find(({ id }) => id === source.id)?.revoked ?? null,
      liveSessionsAfterSwitch: afterSwitch.filter(({ revoked }) => !revoked)
        .length,
      signedOut,
      signedOutAfterRelaunch,
      liveSessionsAfterLogout: final.filter(({ revoked }) => !revoked).length,
    };
    if (
      !proof.sessionKeptAcrossRelaunch ||
      signedIn.apple !== '1' ||
      switched.google !== '1' ||
      switched.apple !== '0' ||
      proof.sourceRevokedAfterSwitch !== true ||
      proof.liveSessionsAfterSwitch !== 1 ||
      signedOut.apple !== '0' ||
      signedOut.google !== '0' ||
      signedOutAfterRelaunch.apple !== '0' ||
      signedOutAfterRelaunch.google !== '0' ||
      proof.liveSessionsAfterLogout !== 0
    )
      throw new Error(`Account case failed: ${JSON.stringify(proof)}`);
    return proof;
  },

  async challenge(context) {
    const { sim, db, capture } = context;
    const session = await signInApple(context);
    const attempts = async () =>
      (
        await db.query<{ reflection_text: string | null }>(
          'select reflection_text from justgo.attempts where user_id=$1',
          [session.user_id],
        )
      ).rows;
    const versions = async () =>
      (
        await db.query<{ n: number }>(
          'select count(*)::int as n from justgo.journal_versions where user_id=$1',
          [session.user_id],
        )
      ).rows[0]!.n;
    await capture('01-deck');
    await sim.tap(
      { label: "I'll do it, accept challenge", type: 'Button' },
      { label: 'Completed', type: 'Button' },
    );
    await capture('02-active');
    await sim.tap(
      { label: 'Completed', type: 'Button' },
      { label: 'That’s a win!' },
    );
    await capture('03-success');
    // The heading and the text area share the name "Your reflection".
    const field = { id: 'reflection-input' };
    await sim.tap({ label: 'Continue', type: 'Button' }, field);
    await capture('04-reflection-empty');
    await sim.tap(field);
    sim.type('Synthetic verify reflection.');
    // The submit button reads Skip until the field has text.
    await sim.waitFor({ id: 'reflection-submit', label: 'Save Reflection' });
    await sim.tap(
      { id: 'reflection-submit' },
      { label: "I'll do it, accept challenge", type: 'Button' },
    );
    for (let waited = 0; ; waited += 500) {
      if ((await attempts()).length === 1 && (await versions()) === 1) break;
      if (waited > 15_000) throw new Error('The completion did not sync');
      await sleep(500);
    }
    await sim.tap(
      { label: 'Progress', type: 'Button' },
      { id: 'progress-value-reps' },
    );
    const reps = sim.find({ id: 'progress-value-reps' })?.AXLabel ?? null;
    await capture('05-progress');
    await sim.relaunch();
    await sim.tap(
      { label: 'Progress', type: 'Button' },
      { id: 'progress-value-reps' },
    );
    const repsAfterRelaunch =
      sim.find({ id: 'progress-value-reps' })?.AXLabel ?? null;
    const rows = await attempts();
    const proof = {
      entryPoint:
        'Welcome > Sign in with Apple > Accept challenge > Completed > Continue > Save Reflection > Progress > relaunch > Progress',
      serverAttempts: rows.length,
      serverReflectionText: rows[0]?.reflection_text ?? null,
      serverJournalVersions: await versions(),
      progressReps: reps,
      progressRepsAfterRelaunch: repsAfterRelaunch,
    };
    if (
      proof.serverAttempts !== 1 ||
      proof.serverReflectionText !== null ||
      proof.serverJournalVersions !== 1 ||
      reps !== '1' ||
      repsAfterRelaunch !== '1'
    )
      throw new Error(`Challenge case failed: ${JSON.stringify(proof)}`);
    return proof;
  },
};

async function drive(names: string[]) {
  const runId = process.env.JUSTGO_VERIFY_RUN_ID ?? '';
  if (!/^[A-Za-z0-9-]{1,80}$/.test(runId))
    throw new Error('Set JUSTGO_VERIFY_RUN_ID; bin/verify does this');
  for (const name of names)
    if (!cases[name])
      throw new Error(
        `No native case ${name}; choose from ${Object.keys(cases).join(', ')}`,
      );
  if (!existsSync(appPath))
    throw new Error('No simulator app; run bin/verify native build first');
  const serving = JSON.parse(
    readFileSync(path.join(instanceState(root), 'serving.json'), 'utf8'),
  ) as { native?: boolean };
  if (!serving.native)
    throw new Error('Run bin/verify serve --native before a native drive');
  const { migrationUrl } = journeyEnvironment(process.env);
  const db = new pg.Pool({
    connectionString: migrationUrl,
    max: 1,
    ssl: false,
  });
  // A disposable simulator keeps synthetic Keychain items off every other
  // device: erase clears them between cases and delete removes them after.
  const sim = Simulator.create(`JustGO verify ${runId}`);
  const evidence = path.join(root, '.local/verify-justgo', runId, 'native');
  const results: Record<string, unknown> = {};
  const remotes = new Set<string>();
  let failed = false;
  try {
    for (const name of names) {
      const folder = path.join(evidence, name);
      mkdirSync(folder, { recursive: true });
      const context: Context = {
        sim,
        db,
        sample: async () => {
          for (const peer of peers(sim.appPid())) remotes.add(peer);
        },
        // Screens are captured only before any text is typed, so no
        // screenshot holds input. The tree keeps labels and masks values.
        capture: async (step) => {
          await context.sample();
          sim.axe('screenshot', '--output', path.join(folder, `${step}.png`));
          const masked = JSON.stringify(
            sim.tree(),
            (key, value: unknown) =>
              key === 'AXValue' && typeof value === 'string' && value.length > 1
                ? '[masked]'
                : value,
            2,
          );
          await writeFile(path.join(folder, `${step}.ui.json`), masked);
        },
      };
      try {
        sim.fresh();
        await sim.open();
        await context.sample();
        const proof = await cases[name]!(context);
        await context.sample();
        results[name] = { passed: true, ...proof };
        console.info(`passed ${name}`);
      } catch (error) {
        failed = true;
        results[name] = {
          passed: false,
          error: error instanceof Error ? error.message : String(error),
        };
        try {
          sim.axe('screenshot', '--output', path.join(folder, 'failure.png'));
        } catch {
          // The screenshot is best effort after a failure.
        }
        console.error(
          `failed ${name}: ${String(results[name] && (results[name] as { error: string }).error)}`,
        );
      }
    }
  } finally {
    await db.end();
    sim.delete();
  }
  const outside = [...remotes].filter(
    (peer) => !loopback.has(peer.split(' ')[0]!),
  );
  const reachability: string[] = [];
  const hosted: string[] = [];
  for (const peer of outside)
    ((await isReachabilityProbe(peer)) ? reachability : hosted).push(peer);
  if (hosted.length) failed = true;
  if (hosted.length)
    console.error(`failed: the app reached ${hosted.join(', ')}`);
  await writeFile(
    path.join(evidence, 'proof.json'),
    `${JSON.stringify(
      {
        runId,
        results,
        tcpPeers: [...remotes],
        reachabilityProbe: {
          host: 'clients3.google.com',
          issue: 'https://github.com/anthonyyoo24/justgo/issues/608',
          peers: reachability,
        },
        hostedPeers: hosted,
      },
      null,
      2,
    )}\n`,
  );
  console.info(`Evidence: ${path.relative(root, evidence)}`);
  if (failed) process.exitCode = 1;
}

function clean() {
  rmSync(buildDir, { recursive: true, force: true });
  rmSync(path.join(root, 'apps/mobile/ios'), { recursive: true, force: true });
  console.info('Removed the simulator build and the generated ios folder');
}

const [command, ...rest] = process.argv.slice(2);
try {
  if (command === 'build') build();
  else if (command === 'drive' && rest.length) await drive(rest);
  else if (command === 'clean') clean();
  else throw new Error('Usage: native.ts build | drive <case>... | clean');
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
