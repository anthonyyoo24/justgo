import { execFileSync, spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { changedPaths, patchIdsOf } from './git.mjs';

// Anthony's phone runs the Mac mini's preview-8081 worktree (branch
// preview/8081), which holds copies of work in progress. A fix branch cut
// from preview carries preview-only commits, so it cannot land as its own
// PR, and a fix that only preview holds never reaches main. On 2026-11-26 a
// day-sheet keyboard fix started from preview commit 082a90c1, and five
// earlier day-sheet fixes turned out to live only on the phone. This script
// is the one way work reaches preview, and the preview-pick hook denies raw
// cherry-picks and merges there.
//
// Usage, in any JustGO checkout on the Mac mini:
//   node scripts/quality/preview.mjs pick <commit>...   copy commits into preview
//   node scripts/quality/preview.mjs check <commit>...  run pick's check only
//   node scripts/quality/preview.mjs sync               merge origin/main into preview
//   node scripts/quality/preview.mjs orphans            list preview work no PR carries

export const previewBranch = 'preview/8081';

const git = (args, cwd) =>
  execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: Infinity,
  }).trim();

const lines = (text) => text.split('\n').filter(Boolean);

// The commits a branch brings on top of main, oldest first, with whether each
// is a merge and whether preview already holds it.
export function commitsSince(commit, { cwd, main, preview }) {
  const onPreview = new Set(lines(git(['rev-list', preview, `^${main}`], cwd)));
  return lines(
    git(
      ['log', '--reverse', '--format=%H %P%x09%s', `${main}..${commit}`],
      cwd,
    ),
  ).map((line) => {
    const [ids, subject = ''] = line.split('\t');
    const [sha, ...parents] = ids.split(' ');
    return {
      sha,
      subject,
      merge: parents.length > 1,
      onPreview: onPreview.has(sha),
    };
  });
}

// A commit a fix branch must not carry: one that preview holds, or a merge,
// that no open PR carries. A branch cut from main or stacked on an open PR's
// branch has none.
export const foreignCommits = (commits, carried) =>
  commits.filter(
    ({ sha, merge, onPreview }) => (merge || onPreview) && !carried.has(sha),
  );

// Preview commits that match no commit in main or in a PR, by patch or by
// title. A PR's commit can change after its copy reaches preview, and a
// squash merge lists its commits' titles in its message.
export const orphanCommits = (previewCommits, carriedIds, carriedTitles) =>
  previewCommits
    .filter(
      ({ patchId, subject }) =>
        !carriedIds.has(patchId) && !carriedTitles.has(subject),
    )
    .map(({ sha }) => sha);

export function refusal(commit, foreign) {
  const listed = foreign
    .map(
      ({ sha, merge, subject }) =>
        `  ${sha.slice(0, 8)} ${merge ? '(merge) ' : ''}${subject}`,
    )
    .join('\n');
  return (
    `${commit.slice(0, 8)} sits on commits no open PR carries:\n${listed}\n` +
    'Its branch started from preview or merged other work, so it cannot ' +
    'land as its own PR. Start the fix from origin/main, or from the open PR ' +
    'branch it belongs to, cherry-pick only your own commits onto it, and ' +
    'pick that commit instead. Rebase onto origin/main rather than merging it.'
  );
}

// The open and recently merged PR heads, by commit. A merged PR's commits
// stay fetchable through its pull ref after its branch is deleted.
function pullHeads(cwd) {
  const list = (state, limit) =>
    JSON.parse(
      execFileSync(
        'gh',
        [
          'pr',
          'list',
          '--state',
          state,
          '--limit',
          String(limit),
          '--json',
          'headRefOid',
        ],
        { cwd, encoding: 'utf8', timeout: 30000 },
      ),
    ).map(({ headRefOid }) => headRefOid);
  return { open: list('open', 200), merged: list('merged', 200) };
}

function fetchCommits(heads, cwd) {
  if (heads.length === 0) return;
  execFileSync('git', ['fetch', '-q', 'origin', 'main', ...heads], {
    cwd,
    stdio: ['ignore', 'ignore', 'pipe'],
    timeout: 120000,
  });
}

const commitsOf = (heads, main, cwd) =>
  heads.length === 0
    ? new Set()
    : new Set(lines(git(['rev-list', ...heads, `^${main}`], cwd)));

export function check(commits, { cwd, main, preview, openHeads }) {
  const carried = commitsOf(openHeads, main, cwd);
  const problems = [];
  for (const commit of commits) {
    const sha = git(['rev-parse', '--verify', `${commit}^{commit}`], cwd);
    const foreign = foreignCommits(
      commitsSince(sha, { cwd, main, preview }),
      carried,
    );
    if (foreign.length > 0) problems.push(refusal(sha, foreign));
  }
  return problems;
}

export function orphans({ cwd, main, preview, heads }) {
  const range = [preview, `^${main}`];
  const previewIds = patchIdsOf(range, cwd);
  const commits = lines(
    git(['log', '--no-merges', '--format=%H %h %cs %s', ...range], cwd),
  ).map((line) => {
    const [sha, short, date, ...words] = line.split(' ');
    const subject = words.join(' ');
    return {
      sha,
      line: `${short} ${date} ${subject}`,
      subject,
      patchId: previewIds.get(sha),
    };
  });
  if (commits.length === 0) return [];
  // A squash merge lands after the copy, so main's commits since the oldest
  // preview commit cover every PR that has merged.
  const [since] = lines(
    git(['log', '--reverse', '--no-merges', '--format=%cI', ...range], cwd),
  );
  const mainSince = [`--since=${since}`, main];
  const prs = heads.length ? [...heads, `^${main}`] : [];
  const carriedIds = new Set([
    ...patchIdsOf(mainSince, cwd).values(),
    ...(prs.length ? patchIdsOf(prs, cwd).values() : []),
  ]);
  const titles = (revisions) =>
    lines(git(['log', '--no-merges', '--format=%s%n%b', ...revisions], cwd))
      .map((title) => title.replace(/^\* /, '').trim())
      .filter(Boolean);
  const carriedTitles = new Set([
    ...titles(mainSince),
    ...(prs.length ? titles(prs) : []),
  ]);
  const unmatched = new Set(orphanCommits(commits, carriedIds, carriedTitles));
  // A commit main holds under other titles, one a later preview commit
  // superseded, and a revert with the commit it undid match nothing above.
  // Once preview's copy of every path such a commit changed equals main's,
  // the phone shows nothing that main lacks, so only a commit that changed a
  // path where preview still differs from main stays listed.
  const differs = new Set(changedPaths(`${main}..${preview}`, cwd));
  return commits
    .filter(
      ({ sha }) =>
        unmatched.has(sha) &&
        changedPaths(`${sha}^!`, cwd).some((path) => differs.has(path)),
    )
    .map(({ line }) => line);
}

// The worktree that has preview checked out, or undefined.
export function previewWorktree(cwd, branch = previewBranch) {
  let path;
  for (const line of git(['worktree', 'list', '--porcelain'], cwd).split(
    '\n',
  )) {
    if (line.startsWith('worktree ')) path = line.slice('worktree '.length);
    if (line === `branch refs/heads/${branch}`) return path;
  }
  return undefined;
}

function printOrphans(cwd, heads) {
  const left = orphans({
    cwd,
    main: 'origin/main',
    preview: previewBranch,
    heads,
  });
  if (left.length === 0) {
    console.log('Every preview commit is in main or in a PR.');
    return;
  }
  console.log(
    `${left.length} preview commits are in no PR and not in main. Each is ` +
      'work only the phone has: carry it in its PR, or revert it on preview ' +
      'if it was dropped.',
  );
  for (const line of left) console.log(`  ${line}`);
}

function main(argv) {
  const [command, ...commits] = argv;
  const cwd = process.cwd();
  const usage =
    'Usage: node scripts/quality/preview.mjs pick|check <commit>... | sync | orphans';
  if (!['pick', 'check', 'sync', 'orphans'].includes(command ?? '')) {
    console.error(usage);
    return 2;
  }
  if ((command === 'pick' || command === 'check') && commits.length === 0) {
    console.error(usage);
    return 2;
  }
  const heads = pullHeads(cwd);
  fetchCommits([...heads.open, ...heads.merged], cwd);
  if (command === 'orphans') {
    printOrphans(cwd, [...heads.open, ...heads.merged]);
    return 0;
  }
  const worktree = previewWorktree(cwd);
  if (command !== 'check' && !worktree) {
    console.error(`No worktree has ${previewBranch} checked out.`);
    return 1;
  }
  if (command === 'pick' || command === 'check') {
    const problems = check(commits, {
      cwd,
      main: 'origin/main',
      preview: previewBranch,
      openHeads: heads.open,
    });
    if (problems.length > 0) {
      console.error(problems.join('\n\n'));
      return 1;
    }
    if (command === 'check') {
      console.log('Each commit sits on main or on an open PR branch.');
      return 0;
    }
  }
  if (git(['status', '--porcelain', '--untracked-files=no'], worktree)) {
    console.error(`${worktree} has uncommitted changes. Leave them alone.`);
    return 1;
  }
  const step =
    command === 'sync'
      ? ['merge', '--no-edit', 'origin/main']
      : ['cherry-pick', ...commits];
  const result = spawnSync('git', step, { cwd: worktree, stdio: 'inherit' });
  if (result.status !== 0) {
    console.error(
      `git ${step[0]} stopped in ${worktree}. Resolve it there and run ` +
        `\`git ${step[0]} --continue\`, or \`git ${step[0]} --abort\`.`,
    );
    return result.status ?? 1;
  }
  printOrphans(cwd, [...heads.open, ...heads.merged]);
  return 0;
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(self))
  process.exitCode = main(process.argv.slice(2));
