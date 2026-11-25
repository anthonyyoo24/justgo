import {
  closeSync,
  fstatSync,
  openSync,
  readFileSync,
  readSync,
  realpathSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isVerifier } from './verifier-model.mjs';

// PreToolUse hook on every tool. Every turn rereads the whole context, so a
// long context costs more on each step. The hook makes a long session or agent
// hand off before it compacts (AGENTS.md "Agent effort"):
// - A manager session stops starting agents once its context reaches
//   MAIN_AGENT_LIMIT. Every other tool, start_session and SendMessage
//   included, stays allowed, so it can finish its change and hand off.
//   A manager is a main session whose transcript shows it started a session
//   (start_session, not an own_initiative proposal card) or merged a PR
//   directly with merge:pr (not --auto, which every builder runs on its own
//   PR). Other main sessions are builders: they keep starting agents and
//   rely on auto-compaction. A verifier agent is never denied by this limit.
// - A subagent has every tool call denied once its own context reaches
//   SUBAGENT_LIMIT, except the call that returns its report, so it ends its
//   turn with a hand-over note instead of working on.
// Claude Code writes the message that makes a tool call only after its
// PreToolUse hooks run, so the hook measures the response before it. The hook
// allows the call when it cannot read or parse the transcript.

export const MAIN_AGENT_LIMIT = 150_000;
export const SUBAGENT_LIMIT = 170_000;

// Tools that start an agent from the main session. Task is the older name.
const agentTools = new Set(['Agent', 'Task']);
// The tool a subagent in the desktop app calls to return its report. Denying
// it would leave the agent no way to hand over.
const handbackTools = new Set(['SubagentHandback']);

// The manager scan reads at most the newest MANAGER_SCAN_MAX_BYTES of the
// main transcript, in chunks. It runs only for a non-verifier agent past the
// limit. A transcript larger than that with no signal in the window counts as
// a builder, which allows the call.
export const MANAGER_SCAN_MAX_BYTES = 256 * 1024 * 1024;
const SCAN_CHUNK_BYTES = 4 * 1024 * 1024;

// Transcripts can pass 100 MB, so the newest usage is searched in a window
// from the end that doubles up to TAIL_MAX_BYTES. The longest line between the
// newest usage and the end of a real JustGO transcript was about 160 KB.
const TAIL_START_BYTES = 256 * 1024;
const TAIL_MAX_BYTES = 32 * 1024 * 1024;

// Claude Code passes agent_id only to hooks that fire inside a subagent, and
// transcript_path is always the main session's. The subagent writes its own
// transcript to <session>/subagents/agent-<agent_id>.jsonl beside it.
export function transcriptOf(event) {
  const main = event.transcript_path;
  if (typeof main !== 'string' || main === '') return undefined;
  const agent = event.agent_id;
  if (agent === undefined) return main;
  if (typeof agent !== 'string' || !/^[\w-]+$/.test(agent)) return undefined;
  return join(
    dirname(main),
    basename(main, '.jsonl'),
    'subagents',
    `agent-${agent}.jsonl`,
  );
}

// The context of a transcript entry: the input tokens of an assistant
// message, cached or not. Synthetic messages carry zero usage and are skipped,
// and so is a line Claude Code has not finished writing.
function contextOf(line) {
  if (!line.includes('"usage"')) return undefined;
  let entry;
  try {
    entry = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (entry?.type !== 'assistant') return undefined;
  const usage = entry.message?.usage;
  if (typeof usage?.input_tokens !== 'number') return undefined;
  const total =
    usage.input_tokens +
    (usage.cache_read_input_tokens ?? 0) +
    (usage.cache_creation_input_tokens ?? 0);
  return total > 0 ? total : undefined;
}

// The current context of a transcript, read from its tail. Throws when the
// file cannot be read, and returns undefined when no usage is found.
export function currentContext(path) {
  const fd = openSync(path, 'r');
  try {
    const size = fstatSync(fd).size;
    for (let window = TAIL_START_BYTES; ; window *= 2) {
      const length = Math.min(window, size);
      const buffer = Buffer.alloc(length);
      readSync(fd, buffer, 0, length, size - length);
      const lines = buffer.toString('utf8').split('\n');
      // The first line is cut off unless the window holds the whole file.
      const first = length < size ? 1 : 0;
      for (let i = lines.length - 1; i >= first; i--) {
        const tokens = contextOf(lines[i]);
        if (tokens !== undefined) return tokens;
      }
      if (length === size || window >= TAIL_MAX_BYTES) return undefined;
    }
  } finally {
    closeSync(fd);
  }
}

// A command that runs merge:pr or merge-pr.mjs, up to the end of that
// command in the shell text, as in `pnpm -s run merge:pr 7 --head <sha>`.
const mergeCommand =
  /\b(?:pnpm\s+(?:-\S+\s+)*(?:run\s+(?:-\S+\s+)*)?merge:pr|node\s+\S*merge-pr\.mjs)\b[^\n;&|]*/g;
const armOnly = /\s--(?:auto|disable-auto)\b/;

// Whether one tool call is a manager's: starting a session, or merging a PR
// directly. A proposal card (own_initiative) is open to every session, and so
// is arming or disarming auto-merge.
export function isManagerCall(name, input) {
  if (name === 'mcp__ccd_session__start_session')
    return input?.initiation !== 'own_initiative';
  if (name !== 'Bash' || typeof input?.command !== 'string') return false;
  return [...input.command.matchAll(mergeCommand)].some(
    ([found]) => !armOnly.test(found),
  );
}

// Whether a transcript line is an assistant message with a manager's call.
function managerLine(line) {
  if (!line.includes('"tool_use"')) return false;
  if (
    !line.includes('mcp__ccd_session__start_session') &&
    !line.includes('merge:pr') &&
    !line.includes('merge-pr.mjs')
  )
    return false;
  let entry;
  try {
    entry = JSON.parse(line);
  } catch {
    return false;
  }
  if (entry?.type !== 'assistant') return false;
  const content = entry.message?.content;
  return (
    Array.isArray(content) &&
    content.some(
      (block) =>
        block?.type === 'tool_use' && isManagerCall(block.name, block.input),
    )
  );
}

// Whether the main transcript shows a manager's call in its newest
// MANAGER_SCAN_MAX_BYTES. Throws when the file cannot be read.
export function isManager(path) {
  const fd = openSync(path, 'r');
  try {
    const size = fstatSync(fd).size;
    const start = Math.max(0, size - MANAGER_SCAN_MAX_BYTES);
    // The first line is cut off unless the scan starts at the file's start.
    let skip = start > 0;
    let rest = '';
    const buffer = Buffer.alloc(SCAN_CHUNK_BYTES);
    for (let position = start; position < size;) {
      const read = readSync(fd, buffer, 0, SCAN_CHUNK_BYTES, position);
      if (read === 0) break;
      position += read;
      const lines = (rest + buffer.toString('utf8', 0, read)).split('\n');
      rest = lines.pop();
      for (const line of lines) {
        if (skip) skip = false;
        else if (managerLine(line)) return true;
      }
    }
    return !skip && managerLine(rest);
  } finally {
    closeSync(fd);
  }
}

const thousands = (tokens) => `${Math.round(tokens / 1000)}k`;

export const mainReason = (tokens) =>
  `This session's context is ${thousands(tokens)} tokens, at or above the ` +
  `${thousands(MAIN_AGENT_LIMIT)} handoff limit, so the context-handoff hook ` +
  'denies new agents here. Finish and commit the current change, then hand ' +
  'off as AGENTS.md "Agent effort" says: write a resume note of at most ' +
  'about 40 lines (goal, landed and open PRs with verdict state, decisions, ' +
  'running sessions, next steps, decision trail path), start the new session ' +
  'with `start_session`, `context: "fresh"` and the note as its ' +
  '`background`, and tell Anthony its link in one line. A turn that another ' +
  "session's report or an automated event started can only propose a card, " +
  "so if this turn is one, hand off on Anthony's next message. Verifier " +
  'agents, start_session, SendMessage and every other tool still work.';

export const agentReason = (tokens) =>
  `Your context is ${thousands(tokens)} tokens, at or above the ` +
  `${thousands(SUBAGENT_LIMIT)} agent limit, so the context-handoff hook ` +
  'denies every tool call from now on. Stop working and end your turn with a ' +
  'short hand-over note for your parent: what is done, what is left, the ' +
  'branch, worktree and files, and any uncommitted changes. Return it with ' +
  'SubagentHandback when you have that tool, otherwise as your final ' +
  'message. Your parent starts a fresh agent from the note.';

// The rule for each kind of caller: which tool calls it guards, its limit,
// whether the caller is held to it past the limit, and its reason.
const rules = {
  main: {
    guards: (event) =>
      agentTools.has(event.tool_name) && !isVerifier(event.tool_input ?? {}),
    limit: MAIN_AGENT_LIMIT,
    holds: isManager,
    reason: mainReason,
  },
  agent: {
    guards: (event) => !handbackTools.has(event.tool_name),
    limit: SUBAGENT_LIMIT,
    holds: () => true,
    reason: agentReason,
  },
};

export function output(event) {
  const rule = rules[event.agent_id === undefined ? 'main' : 'agent'];
  if (!rule.guards(event)) return undefined;
  const path = transcriptOf(event);
  if (path === undefined) return undefined;
  const tokens = currentContext(path);
  if (tokens === undefined || tokens < rule.limit) return undefined;
  if (!rule.holds(path)) return undefined;
  return {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: rule.reason(tokens),
    },
  };
}

// Runs on every tool call, so its own failure allows the call. It prints no
// decision, and stderr says why for the debug log.
function main() {
  let result;
  try {
    result = output(JSON.parse(readFileSync(0, 'utf8')));
  } catch (error) {
    process.stderr.write(
      `context-handoff: allowed, transcript unreadable: ${error.message}\n`,
    );
    return;
  }
  if (result) process.stdout.write(JSON.stringify(result));
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(self))
  main();
