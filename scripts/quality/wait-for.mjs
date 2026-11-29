#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Wait until a shell command succeeds, with a deadline. Agents use it in place
// of a hand-written `until ...; do sleep ...; done` loop, which runs forever
// when its condition never comes true and outlives the session that started
// it. macOS has no `timeout` command, so this is the bounded wait.
//
//   node scripts/quality/wait-for.mjs [--timeout 20m] [--every 10s] -- <command>
//
// It runs `<command>` with /bin/sh every `--every` until it exits 0, then
// prints that try's output and exits 0. At the deadline it kills the running
// try, prints the last output and exits 124, as `timeout` does. The deadline
// defaults to 20 minutes and may not pass 2 hours. Write the condition with
// `!` to wait for something to stop, such as `! kill -0 <pid>`. Stopping this
// script with a signal stops the running try and its children too.
//
// A check that talks to GitHub (`gh` or api.github.com) waits at least 60
// seconds between tries and defaults to 60, because frequent automated
// requests can get the account flagged. It backs off as pstack's watch-pr
// does: after a try whose output shows a retryable GitHub error (a 5xx, a
// rate limit or a dropped connection), the next wait doubles from `--every`
// up to 5 minutes, any other try resets it, and 5 such errors in a row stop
// the wait with exit 75. A check that is only not ready yet is not an error.
// For a PR or CI wait, use the app's PR notifications or pstack's watch-pr
// first, and this only when neither fits.

export const defaults = { timeout: 20 * 60_000, every: 10_000 };
export const maxTimeout = 2 * 60 * 60_000;
export const timedOut = 124;

export const githubEvery = 60_000;
export const maxBackoff = 5 * 60_000;
export const maxGitHubErrors = 5;
export const gaveUp = 75;

// A try whose output shows GitHub failed to answer, not that the condition is
// still false.
export function githubError(output) {
  return /\bHTTP (?:5\d\d|429)\b|rate limit|error connecting to|connection (?:reset|refused)|i\/o timeout|TLS handshake timeout|\b50[234] (?:Bad Gateway|Service Unavailable|Gateway Time-?out)\b/i.test(
    output,
  );
}

// The wait after `errors` GitHub errors in a row: `every`, then doubling up to
// maxBackoff, as watch-pr's queryBackoffSeconds.
export function backoff(every, errors) {
  if (errors <= 0) return every;
  return Math.min(every * 2 ** (errors - 1), Math.max(every, maxBackoff));
}

// Whether the check calls the gh CLI or the GitHub API.
export function talksToGitHub(command) {
  return /(?:^|[\s;&|()`'"$])gh(?:\s|$)|api\.github\.com/.test(command);
}

const units = { ms: 1, s: 1000, m: 60_000, h: 3_600_000 };

// `90`, `90s`, `20m`, `1h` or `500ms`. A bare number is seconds.
export function duration(text) {
  const match = /^(\d+(?:\.\d+)?)(ms|s|m|h)?$/.exec(text ?? '');
  if (!match) throw new Error(`not a duration: ${text}`);
  return Math.round(Number(match[1]) * units[match[2] ?? 's']);
}

export function parseArgs(argv) {
  const options = { ...defaults };
  let everyGiven = false;
  let at = 0;
  for (; at < argv.length && argv[at] !== '--'; at += 1) {
    const flag = argv[at];
    if (!flag.startsWith('-')) throw new Error('give the command after --');
    if (flag !== '--timeout' && flag !== '--every')
      throw new Error(`unknown option: ${flag}`);
    options[flag.slice(2)] = duration(argv[(at += 1)]);
    if (flag === '--every') everyGiven = true;
  }
  const command = argv.slice(at + 1).join(' ');
  if (at === argv.length || !command.trim())
    throw new Error('give the command after --');
  if (options.timeout > maxTimeout)
    throw new Error('--timeout may not pass 2h; split the wait instead');
  if (options.every < 100) throw new Error('--every must be at least 100ms');
  if (talksToGitHub(command)) {
    if (!everyGiven) options.every = githubEvery;
    else if (options.every < githubEvery)
      throw new Error(
        "--every must be at least 60s for a check that talks to GitHub (gh or api.github.com). For a PR or CI wait, use the app's PR notifications or pstack's skills/poteto-mode/scripts/watch-pr/watch-pr first",
      );
  }
  return { ...options, command, github: talksToGitHub(command) };
}

// The process groups of the tries still running, so a signal that stops this
// script stops them too.
const running = new Set();

const killGroup = (child) => {
  try {
    process.kill(-child.pid, 'SIGKILL');
  } catch {
    child.kill('SIGKILL');
  }
};

function attempt(command, budget) {
  return new Promise((resolve) => {
    const child = spawn('/bin/sh', ['-c', command], {
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    });
    running.add(child);
    let output = '';
    const keep = (chunk) => {
      output = (output + chunk).slice(-8192);
    };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    let settled = false;
    let drain;
    const finish = (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(drain);
      running.delete(child);
      // A background process the check started can hold its output open
      // long after the check exits, so stop listening rather than wait.
      child.stdout.destroy();
      child.stderr.destroy();
      resolve({ code, output });
    };
    // The try runs in its own process group, so its children die with it.
    const timer = setTimeout(() => killGroup(child), budget);
    child.on('error', (error) => {
      output = String(error);
      finish(127);
    });
    child.on('exit', (code) => {
      drain = setTimeout(() => finish(code ?? timedOut), 200);
    });
    child.on('close', (code) => finish(code ?? timedOut));
  });
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function waitFor(
  { command, timeout, every, github = false },
  now = Date.now,
  wait = pause,
) {
  const start = now();
  const deadline = start + timeout;
  let tries = 0;
  let errors = 0;
  for (;;) {
    tries += 1;
    const { code, output } = await attempt(
      command,
      Math.max(1, deadline - now()),
    );
    const elapsed = now() - start;
    if (code === 0) return { ok: true, tries, elapsed, output };
    errors = github && githubError(output) ? errors + 1 : 0;
    if (errors >= maxGitHubErrors)
      return { ok: false, gaveUp: true, tries, elapsed, output };
    const left = deadline - now();
    if (left <= 0) return { ok: false, tries, elapsed, output };
    await wait(Math.min(backoff(every, errors), left));
  }
}

async function main() {
  for (const [signal, code] of [
    ['SIGINT', 130],
    ['SIGTERM', 143],
    ['SIGHUP', 129],
  ])
    process.on(signal, () => {
      for (const child of running) killGroup(child);
      process.exit(code);
    });
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`wait-for: ${error.message}\n`);
    process.exit(2);
  }
  const result = await waitFor(options);
  process.stdout.write(result.output);
  const seconds = Math.round(result.elapsed / 1000);
  process.stderr.write(
    result.ok
      ? `wait-for: ready after ${seconds}s and ${result.tries} tries\n`
      : result.gaveUp
        ? `wait-for: stopped after ${maxGitHubErrors} GitHub errors in a row (${seconds}s, ${result.tries} tries); report it instead of retrying\n`
        : `wait-for: gave up after ${seconds}s and ${result.tries} tries\n`,
  );
  process.exit(result.ok ? 0 : result.gaveUp ? gaveUp : timedOut);
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(self))
  await main();
