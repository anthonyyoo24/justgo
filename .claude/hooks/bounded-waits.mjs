import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { shellText } from './shell-text.mjs';

// A hand-written `until <check>; do sleep 5; done` has no deadline. When the
// check never comes true it runs until someone kills it, often long after the
// session that started it in the background has ended. This PreToolUse hook
// denies a Bash call that writes a `while` or `until` loop that sleeps, and
// points at scripts/quality/wait-for.mjs, which has a deadline. A loop that
// reads its input (`while read line`) ends with that input and stays allowed,
// and so does a `for` loop. Monitor commands are not checked: Monitor kills
// its command at its own timeout. The hook never blocks on its own failure,
// because every Bash call runs it.

const loopStart =
  /(?:^|[;&|\n({`]|\b(?:do|then|else|elif)\b)[\s!]*(?:while|until)\s+([^;\n]*)/g;
const readsInput = /^(?:[A-Za-z_]\w*=\S*\s+)*read\b/;

export function blocks(command) {
  const text = shellText(command);
  // A loop counts when a `sleep` comes after its start. One pass finds the
  // last `sleep`, so the time stays linear in the text.
  let lastSleep = -1;
  for (const match of text.matchAll(/\bsleep\b/g)) lastSleep = match.index;
  if (lastSleep === -1) return false;
  loopStart.lastIndex = 0;
  for (let match; (match = loopStart.exec(text));) {
    if (match.index > lastSleep) return false;
    if (!readsInput.test(match[1])) return true;
  }
  return false;
}

export const reason =
  'This loop sleeps with no deadline, so it can run forever and outlive the ' +
  'session. Wait with the bounded helper instead: ' +
  "`node scripts/quality/wait-for.mjs --timeout 20m --every 15s -- '<check>'`. " +
  'It exits 0 once the check succeeds and 124 at the deadline (at most 2h). ' +
  "Wait for a process to stop with `-- '! kill -0 <pid>'`. Run it with " +
  'run_in_background for one notification when it ends, or use Monitor for a ' +
  'stream of events. A `for` loop with a fixed count is fine too.';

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
