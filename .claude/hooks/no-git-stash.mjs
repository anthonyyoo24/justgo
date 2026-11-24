import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { shellText } from './shell-text.mjs';

// Every worktree of a repository shares one stash (refs/stash), so one agent's
// `git stash pop` can apply another agent's changes. This PreToolUse hook
// denies a Bash call that changes the stash. `git stash list` and
// `git stash show` only read it and stay allowed. The hook never blocks on its
// own failure, because every Bash call runs it.

// `git stash create` only builds a commit object and changes no ref.
const readOnly = new Set(['list', 'show', 'create']);

// Words that may come before `git` in one simple command: shell keywords,
// commands that run another command, and variable assignments. After one of
// these, every word up to `git` counts as its option or argument, as in
// `sudo -u bob git stash` or `timeout 10 git stash`.
const leaders = new Set([
  'if',
  'then',
  'else',
  'elif',
  'do',
  'while',
  'until',
  '!',
  'command',
  'env',
  'exec',
  'nohup',
  'time',
  'nice',
  'sudo',
  'timeout',
  'xargs',
  'caffeinate',
]);
const isGit = (word) => /(?:^|\/)git$/.test(word);
const isAssignment = (word) => /^[A-Za-z_]\w*=/.test(word);

// The stash subcommand of one simple command, '' for a bare `git stash`, or
// undefined when it runs no `git stash`. Words are read one at a time, so the
// time stays linear in the text.
function stashOf(part) {
  const words = part
    .split(/\s+/)
    .map((word) => word.replace(/^[{!$]+|[)}]+$/g, ''))
    .filter(Boolean);
  let at = words.findIndex((word) => !isAssignment(word));
  if (at === -1) return undefined;
  if (!isGit(words[at])) {
    if (!leaders.has(words[at])) return undefined;
    at = words.findIndex((word, index) => index > at && isGit(word));
    if (at === -1) return undefined;
  }
  // git's own options, where -C and -c take the next word as their value.
  at += 1;
  while (words[at]?.startsWith('-'))
    at += words[at] === '-C' || words[at] === '-c' ? 2 : 1;
  return words[at] === 'stash' ? (words[at + 1] ?? '') : undefined;
}

// The stash subcommand of each `git ... stash` in the text.
export function stashCommands(command) {
  return shellText(command)
    .split(/&&|\|\||[;|&\n`(]/)
    .map(stashOf)
    .filter((sub) => sub !== undefined);
}

export function blocks(command) {
  return stashCommands(command).some((sub) => !readOnly.has(sub));
}

export const reason =
  'git stash is shared by every worktree, so another agent can pop your ' +
  'changes or you can pop theirs. Set work aside with a commit on your own ' +
  "branch instead, such as `git add -A && git commit -m 'wip: <what>'`, and " +
  'undo it later with `git reset --soft HEAD~1`. `git stash list` and ' +
  '`git stash show` stay allowed.';

export function output(event) {
  if (event.tool_name !== 'Bash') return undefined;
  const command = event.tool_input?.command;
  if (typeof command !== 'string' || !blocks(command)) return undefined;
  return {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: reason,
    },
  };
}

function main() {
  let result;
  try {
    result = output(JSON.parse(readFileSync(0, 'utf8')));
  } catch {
    return;
  }
  if (result) process.stdout.write(JSON.stringify(result));
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(self))
  main();
