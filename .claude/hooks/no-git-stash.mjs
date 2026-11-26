import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gitCommands } from './git-commands.mjs';

// Every worktree of a repository shares one stash (refs/stash), so one agent's
// `git stash pop` can apply another agent's changes. This PreToolUse hook
// denies a Bash call that changes the stash. `git stash list` and
// `git stash show` only read it and stay allowed. The hook never blocks on its
// own failure, because every Bash call runs it.

// `git stash create` only builds a commit object and changes no ref.
const readOnly = new Set(['list', 'show', 'create']);

// The stash subcommand of each `git ... stash` in the text, or '' for a bare
// `git stash`.
export function stashCommands(command) {
  return gitCommands(command)
    .filter(({ sub }) => sub === 'stash')
    .map(({ args }) => args[0] ?? '');
}

export function blocks(command) {
  return stashCommands(command).some((sub) => !readOnly.has(sub));
}

export const reason =
  'git stash is shared by every worktree, so another agent can pop your ' +
  'changes or you can pop theirs. Set work aside with a commit on your own ' +
  "branch instead, such as `git add <your files> && git commit -m 'wip: <what>'`, and " +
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
