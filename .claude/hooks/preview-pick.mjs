import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Anthony's phone runs the Mac mini's preview-8081 worktree (branch
// preview/8081). Work reaches it only through
// `node scripts/quality/preview.mjs pick <commit>`, which first refuses a
// commit whose branch started from preview or carries work no open PR has.
// This PreToolUse hook denies a Bash call that cherry-picks, merges, rebases,
// pulls or applies patches into preview by hand, and one that starts a new
// branch from preview. The commands often run over SSH inside a quoted
// string, so the hook reads the text, not parsed git calls. Finishing or
// abandoning a stopped pick (`--continue`, `--abort`, `--skip`, `--quit`) and
// `git revert` stay allowed. The hook never blocks on its own failure,
// because every Bash call runs it.

const preview = /preview[-/]8081/;
// One shell step: text up to the next `;`, `&`, `|` or newline.
const steps = (text) => text.split(/[;&|\n]+/);
const writes =
  /\bgit\b.*?(?<![\w-])(cherry-pick|merge|rebase|pull|am)(?![\w-])(?!\s+--(?:continue|abort|skip|quit)\b)/;
const branchesFrom =
  /\bgit\b.*?(?:\bworktree\s+add\b.*?\s-[bB]\b|\bcheckout\b.*?\s-[bB]\b|\bswitch\b.*?\s-[cC]\b).*?preview\/8081\b/;

const enters = /\bcd\s+(\S+)/;

// A step runs in preview when it names preview itself, as `git -C` does, or
// follows a `cd` into it, as in `ssh mini 'cd …/preview-8081 && git …'`.
export function blocks(command, cwd = '') {
  let inPreview = preview.test(cwd);
  for (const step of steps(command)) {
    const cd = enters.exec(step);
    if (cd) inPreview = preview.test(cd[1]);
    if (branchesFrom.test(step)) return true;
    if (writes.test(step) && (inPreview || preview.test(step))) return true;
  }
  return false;
}

export const reason =
  'Work reaches preview-8081 only through ' +
  '`node scripts/quality/preview.mjs pick <commit>...`, run in a JustGO ' +
  'checkout on the Mac mini. It refuses a commit whose branch started from ' +
  'preview or carries work no open PR has, which is how fixes ended up only ' +
  'on the phone. Start a fix branch from origin/main or from the open PR ' +
  'branch it belongs to, never from preview. `preview.mjs sync` merges ' +
  'origin/main into preview, and `preview.mjs orphans` lists preview work ' +
  'no PR carries.';

export function output(event) {
  if (event.tool_name !== 'Bash') return undefined;
  const command = event.tool_input?.command;
  if (typeof command !== 'string') return undefined;
  if (!blocks(command, typeof event.cwd === 'string' ? event.cwd : ''))
    return undefined;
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
