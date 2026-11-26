import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lstatSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

// A zero-byte file in a commit is almost always a stray: a placeholder a tool
// left, a redirect that wrote nothing, or a file staged by `git add -A`. No
// tracked file needs to be empty, so give one a line of content (a comment
// that says why it exists) rather than adding it here.
const allowed = new Set([]);

const root = fileURLToPath(new URL('../..', import.meta.url));

export function emptyTrackedFiles(cwd = root) {
  return execFileSync('git', ['ls-files', '-z'], { cwd, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean)
    .filter((file) => {
      try {
        const stat = lstatSync(`${cwd}/${file}`);
        return stat.isFile() && stat.size === 0;
      } catch {
        // A file deleted in the working tree is not in the next commit.
        return false;
      }
    });
}

test('no tracked file is empty', () => {
  assert.deepEqual(
    emptyTrackedFiles().filter((file) => !allowed.has(file)),
    [],
  );
});
