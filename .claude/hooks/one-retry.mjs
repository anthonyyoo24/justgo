import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { transcriptOf } from './context-handoff.mjs';
import { shellText } from './shell-text.mjs';

// One retry, then stop. Repeated reruns and reopened PRs are automated GitHub
// activity that can get the owner's account flagged (2026-11-28), and a second
// try rarely fixes what the first did not. This PreToolUse hook denies a Bash
// call that reopens a PR, which agents used to restart CI, and a
// `gh run rerun` of a run this session's transcript already reran. The hook
// never blocks on its own failure, because every Bash call runs it. A rerun
// through a script, an alias or `eval`, and a second re-arm of auto-merge,
// are caught only in review.

// The words after `gh` in each simple command of the Bash text. Quoted strings
// and heredoc bodies are data (see shell-text.mjs).
export function ghCommands(command) {
  return shellText(command)
    .replace(/([<>])&/g, '$1')
    .split(/&&|\|\||[;|&\n`(]/)
    .map((part) => {
      const words = part
        .split(/\s+/)
        .map((word) => word.replace(/^[{!$\\]+|[)}]+$/g, ''))
        .filter(Boolean);
      const at = words.findIndex((word) => /(?:^|\/)gh$/.test(word));
      return at === -1 ? undefined : words.slice(at + 1);
    })
    .filter(Boolean);
}

export const reopens = (command) =>
  ghCommands(command).some(
    ([group, sub]) => group === 'pr' && sub === 'reopen',
  );

// The run ids each `gh run rerun` in the text names, '' for one with no id.
export function rerunIds(command) {
  return ghCommands(command)
    .filter(([group, sub]) => group === 'run' && sub === 'rerun')
    .map((words) => words.slice(2).find((word) => /^\d+$/.test(word)) ?? '');
}

// The Bash commands of earlier tool calls in a transcript, leaving out the
// call being checked.
export function earlierCommands(transcript, currentId) {
  const commands = [];
  for (const line of transcript.split('\n')) {
    if (!line.includes('rerun')) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const content = entry?.message?.content;
    if (entry?.type !== 'assistant' || !Array.isArray(content)) continue;
    for (const block of content)
      if (
        block?.type === 'tool_use' &&
        block.name === 'Bash' &&
        block.id !== currentId &&
        typeof block.input?.command === 'string'
      )
        commands.push(block.input.command);
  }
  return commands;
}

export const reopenReason =
  'Never close and reopen a PR to restart CI. After one failed retry, stop ' +
  'and report to Anthony with the failure.';

export const rerunReason = (id) =>
  `This session already reran ${id ? `run ${id}` : 'a run'} once. One retry, ` +
  'then stop: report the failure to Anthony with its log instead of ' +
  'rerunning it again.';

const deny = (reason) => ({
  hookSpecificOutput: {
    hookEventName: 'PreToolUse',
    permissionDecision: 'deny',
    permissionDecisionReason: reason,
  },
});

export function output(event, read = (path) => readFileSync(path, 'utf8')) {
  if (event.tool_name !== 'Bash') return undefined;
  const command = event.tool_input?.command;
  if (typeof command !== 'string') return undefined;
  if (reopens(command)) return deny(reopenReason);
  const ids = rerunIds(command);
  if (!ids.length) return undefined;
  const path = transcriptOf(event);
  if (!path) return undefined;
  const done = new Set(
    earlierCommands(read(path), event.tool_use_id).flatMap(rerunIds),
  );
  const again = ids.find((id) => done.has(id));
  return again === undefined ? undefined : deny(rerunReason(again));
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
