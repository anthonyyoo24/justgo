import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gitCommands } from './git-commands.mjs';

// Several sessions can share one folder, and a checkout collects stray files
// such as empty placeholders and probe output. `git add -A` and `git add .`
// stage all of them, so a commit can carry another session's work or junk.
// This PreToolUse hook denies a Bash call that stages everything, and asks
// for the changed files by name. `git add -u`, which stages only tracked
// files, stays allowed. The hook never blocks on its own failure, because
// every Bash call runs it.

// The whole-tree pathspecs: the folder itself, the repository root and a glob
// of everything.
const everything = new Set(['.', './', ':/', ':/.', ':', '*', ':/*']);

function stagesEverything(args) {
  let options = true;
  for (const word of args) {
    if (options && word === '--') {
      options = false;
      continue;
    }
    if (options && word.startsWith('--')) {
      if (word === '--all' || word === '--no-ignore-removal') return true;
      continue;
    }
    // Short flags combine, as in `-Av`.
    if (options && /^-[a-zA-Z]+$/.test(word)) {
      if (word.includes('A')) return true;
      continue;
    }
    if (everything.has(word)) return true;
  }
  return false;
}

export function blocks(command) {
  return gitCommands(command).some(
    ({ sub, args }) => sub === 'add' && stagesEverything(args),
  );
}

export const reason =
  '`git add -A`, `git add --all` and `git add .` stage every file in the ' +
  "folder, including other sessions' work and stray empty or probe files. " +
  'Run `git status --short`, then stage the files you changed by name, as in ' +
  '`git add path/to/a.ts path/to/a.test.ts`. A folder you own, such as ' +
  '`git add apps/api/src/feature/`, and `git add -u` for tracked files stay ' +
  'allowed.';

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
