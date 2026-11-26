import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

// Default diff output pairs renames into the new name and quotes non-ASCII
// paths, and `patch-id --stable` ignores whitespace. Each opened a merge gate.
export function changedPaths(range, cwd) {
  return execFileSync(
    'git',
    ['diff', '--name-only', '-z', '--no-renames', range],
    // The default 1 MiB buffer throws on a diff of about 40,000 paths.
    { cwd, encoding: 'utf8', maxBuffer: Infinity },
  )
    .split('\0')
    .filter(Boolean);
}

// Merges two commits in memory, touching no worktree or index. Exit 1 means a
// conflict and lists the conflicted paths. Any other failure throws.
export function mergeTree(ours, theirs, cwd) {
  const result = spawnSync(
    'git',
    [
      'merge-tree',
      '--write-tree',
      '-z',
      '--name-only',
      '--no-messages',
      ours,
      theirs,
    ],
    { cwd, encoding: 'utf8', timeout: 20000 },
  );
  // A missing commit also exits 1, but prints no tree.
  const [tree, ...conflicts] = (result.stdout ?? '')
    .split('\0')
    .filter(Boolean);
  if (
    (result.status !== 0 && result.status !== 1) ||
    !/^[0-9a-f]{40,64}$/.test(tree ?? '')
  )
    throw new Error(
      `git merge-tree ${ours} ${theirs} failed: ${result.stderr || result.error}`,
    );
  return {
    tree,
    clean: result.status === 0,
    conflicts: [...new Set(conflicts)],
  };
}

// Maps each non-merge commit that the revision arguments list to its patch
// id, from one `git log -p`, so a cherry-picked copy matches its source.
// A commit with an empty diff has no patch id and is left out.
export function patchIdsOf(revisions, cwd) {
  const log = execFileSync(
    'git',
    [
      'log',
      '-p',
      '--no-merges',
      '--no-renames',
      '--no-color',
      '--no-ext-diff',
      '--format=commit %H',
      ...revisions,
    ],
    { cwd, encoding: 'utf8', maxBuffer: Infinity },
  );
  const ids = new Map();
  if (!log) return ids;
  const out = execFileSync('git', ['patch-id', '--verbatim'], {
    cwd,
    input: log,
    encoding: 'utf8',
    maxBuffer: Infinity,
  });
  for (const line of out.split('\n')) {
    const [id, commit] = line.split(' ');
    if (id && commit) ids.set(commit, id);
  }
  return ids;
}

export function patchIdOf(diff, cwd) {
  const id = execFileSync('git', ['patch-id', '--verbatim'], {
    cwd,
    input: diff,
    encoding: 'utf8',
  }).split(' ')[0];
  return id || createHash('sha1').update(diff).digest('hex');
}
