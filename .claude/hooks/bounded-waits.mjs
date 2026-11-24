import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { shellText } from './shell-text.mjs';

// A hand-written `until <check>; do sleep 5; done` has no deadline. When the
// check never comes true it runs until someone kills it, often long after the
// session that started it in the background has ended. This PreToolUse hook
// denies a Bash call that writes a `while` or `until` loop that sleeps, and
// points at scripts/quality/wait-for.mjs, which has a deadline. A loop that
// reads its input (`while read line`) ends with that input and stays allowed,
// and so do a `for` loop and a `sleep` outside any loop. Monitor commands are
// not checked: Monitor kills its command at its own timeout. The hook never
// blocks on its own failure, because every Bash call runs it.

// The text splits into simple commands at separators. A command may start
// with keywords (`do`, `then`, `!`, `time` and so on) before its first word.
const separator = /([;&|\n(){}`])/;
const leader = /[ \t]*(?:(do|then|else|elif|time|-p)(?=[ \t]|$)|!)/y;
const loopWord = /^[ \t]*(while|until|done|case|esac)(?=[ \t]|$)/;
const readsInput = /^[ \t]*(?:[A-Za-z_]\w*=\S*[ \t]+)*read\b/;
const sleeps = /\bsleep\b/;
// `done` ends a loop only where a command can start after a list separator.
// After `|`, `(` or `{` it is a `case` pattern, an arithmetic word or a
// parameter such as `${done}`, and inside a `case` a `done)` is a pattern,
// so it closes nothing.
const endsList = new Set([undefined, ';', '&', '\n']);

export function blocks(command) {
  const text = shellText(command);
  if (!sleeps.test(text)) return false;
  // `open` counts the bodies of loops that do not read their input which are
  // still open, and `pending` is the loop whose condition is being read. A
  // `sleep` blocks only inside one of them, so a bounded loop followed by an
  // unrelated `sleep` stays allowed. One pass keeps the time linear.
  const pieces = text.split(separator);
  const frames = [];
  let open = 0;
  let pending;
  let cases = 0;
  for (let index = 0; index < pieces.length; index += 2) {
    const part = pieces[index];
    leader.lastIndex = 0;
    let at = 0;
    for (let match; (match = leader.exec(part)); at = leader.lastIndex)
      if (match[1] === 'do') {
        frames.push(pending === true);
        if (pending === true) open += 1;
        pending = undefined;
      }
    const rest = part.slice(at);
    const word = loopWord.exec(rest)?.[1];
    if (word === 'case' || word === 'esac') {
      cases = Math.max(0, cases + (word === 'case' ? 1 : -1));
      continue;
    }
    if (word === 'done') {
      const pattern = cases > 0 && pieces[index + 1] === ')';
      if (endsList.has(pieces[index - 1]) && !pattern && frames.pop())
        open -= 1;
      continue;
    }
    if (word) {
      const condition = rest.slice(rest.indexOf(word) + word.length);
      pending = !readsInput.test(condition);
      if (pending && sleeps.test(condition)) return true;
      continue;
    }
    if ((open > 0 || pending === true) && sleeps.test(rest)) return true;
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
