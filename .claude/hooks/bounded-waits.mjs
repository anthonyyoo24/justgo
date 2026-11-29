import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { shellText } from './shell-text.mjs';

// A hand-written `until <check>; do sleep 5; done` has no deadline. When the
// check never comes true it runs until someone kills it, often long after the
// session that started it in the background has ended. This PreToolUse hook
// denies a Bash call that writes a `while` or `until` loop that sleeps, and
// points at scripts/quality/wait-for.mjs, which has a deadline. A loop that
// reads its input (`while read line`) ends with that input and stays allowed,
// and so do a `for` loop and a `sleep` before any loop. Monitor commands are
// not checked: Monitor kills its command at its own timeout. The hook never
// blocks on its own failure, because every Bash call runs it.

// The text splits into simple commands at separators. A command may start
// with keywords (`do`, `then`, `!`, `time` and so on) before its first word.
const separator = /[;&|\n(){}`]/;
const leader = /^(?:[ \t]*(?:(?:do|then|else|elif|time|-p)(?=[ \t]|$)|!))*/;
const loopWord = /^[ \t]*(?:while|until)(?=[ \t]|$)/;
const readsInput = /^[ \t]*(?:[A-Za-z_]\w*=\S*[ \t]+)*read\b/;
const sleeps = /\bsleep\b/;

// A `sleep` blocks anywhere after a `while` or `until` loop that does not read
// its input, in its condition, its body or later in the text. The hook does
// not look for where the loop ends: comments, escapes and `${...}` text can
// fake a `done` that the shell never sees, so ending the loop early would let
// a sleeping loop through. A bounded loop followed by `sleep` is denied too,
// and the reason says how to wait instead. One pass keeps the time linear.
export function blocks(command) {
  const text = shellText(command);
  if (!sleeps.test(text)) return false;
  let looping = false;
  for (const part of text.split(separator)) {
    const rest = part.slice(leader.exec(part)[0].length);
    const loop = loopWord.exec(rest);
    if (loop && !readsInput.test(rest.slice(loop[0].length))) looping = true;
    if (looping && sleeps.test(rest)) return true;
  }
  return false;
}

export const reason =
  'This loop sleeps with no deadline, so it can run forever and outlive the ' +
  'session. Wait with the bounded helper instead: ' +
  "`node scripts/quality/wait-for.mjs --timeout 20m --every 60s -- '<check>'`. " +
  'It exits 0 once the check succeeds and 124 at the deadline (at most 2h). ' +
  "Wait for a process to stop with `-- '! kill -0 <pid>'`. Run it with " +
  'run_in_background for one notification when it ends, or use Monitor for a ' +
  'stream of events. A `for` loop with a fixed count is fine too. For a PR ' +
  "or CI wait, first use the app's PR notifications (the ccd_pr monitor or " +
  "Auto-fix) or pstack's skills/poteto-mode/scripts/watch-pr/watch-pr, one " +
  'watcher per PR and no second sleep loop, and wait-for.mjs only when ' +
  'neither fits. A check that calls gh or api.github.com waits at least 60s ' +
  'and backs off up to 5m on GitHub errors.';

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
