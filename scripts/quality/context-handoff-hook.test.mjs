import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  MAIN_AGENT_LIMIT,
  SUBAGENT_LIMIT,
  agentReason,
  currentContext,
  isManagerCall,
  mainReason,
} from '../../.claude/hooks/context-handoff.mjs';

const hook = fileURLToPath(
  new URL('../../.claude/hooks/context-handoff.mjs', import.meta.url),
);

const session = 'aa73327a-5c19-4d43-87c2-3224b7eca9ba';
const agentId = 'ac5d76024b8b62e0c';

// An assistant entry as Claude Code writes it, with the context split across
// the three input counters.
const assistant = (tokens, extra = {}) => ({
  type: 'assistant',
  ...extra,
  message: {
    role: 'assistant',
    usage: {
      input_tokens: 2,
      cache_read_input_tokens: tokens - 1002,
      cache_creation_input_tokens: 1000,
      output_tokens: 50,
    },
  },
});
// An assistant entry that calls one tool, as Claude Code writes it.
const call = (name, input) => ({
  type: 'assistant',
  message: {
    role: 'assistant',
    content: [{ type: 'tool_use', id: 'toolu_call', name, input }],
  },
});
const startSession = (initiation) =>
  call('mcp__ccd_session__start_session', {
    initiation,
    title: 'Build the screen',
    context: 'fresh',
  });
const bash = (command) => call('Bash', { command, description: 'Run it' });
// What makes a main session a manager: it started a session, or it merged a
// PR directly.
const managerStart = startSession('user_asked');
const directMerge = bash('pnpm run merge:pr 683 --head abc1234 2>&1 | tail -3');
// What every builder may do: arm auto-merge on its own PR, propose a card,
// and read a brief that names the manager tools.
const builderCalls = [
  {
    type: 'user',
    message: { content: 'Never call start_session or merge:pr' },
  },
  bash('pnpm run merge:pr 683 --head abc1234 --auto 2>&1 | tail -3'),
  bash('pnpm run merge:pr 683 --disable-auto'),
  startSession('own_initiative'),
  bash('git grep -n merge-pr.mjs'),
];

const toolResult = (bytes) => ({
  type: 'user',
  message: { content: [{ type: 'tool_result', content: 'x'.repeat(bytes) }] },
});

const write = (path, entries) =>
  writeFileSync(
    path,
    entries.map((entry) => JSON.stringify(entry) + '\n').join(''),
  );

// A project folder laid out as Claude Code 2.1 writes it: the main transcript
// <session>.jsonl and each subagent's <session>/subagents/agent-<id>.jsonl.
function project({ main, agent }) {
  const dir = mkdtempSync(join(tmpdir(), 'context-handoff-'));
  const transcript = join(dir, `${session}.jsonl`);
  if (main) write(transcript, main);
  if (agent) {
    mkdirSync(join(dir, session, 'subagents'), { recursive: true });
    write(join(dir, session, 'subagents', `agent-${agentId}.jsonl`), agent);
  }
  return transcript;
}

// Runs the hook as Claude Code does, with the fields a real PreToolUse input
// carried: agent_id only inside a subagent, and the main transcript_path.
function run(transcript, tool, { inAgent = false, input = {} } = {}) {
  const event = {
    session_id: session,
    transcript_path: transcript,
    cwd: tmpdir(),
    hook_event_name: 'PreToolUse',
    tool_name: tool,
    tool_input: input,
    tool_use_id: 'toolu_test',
    ...(inAgent && { agent_id: agentId, agent_type: 'general-purpose' }),
  };
  const result = spawnSync('node', [hook], {
    input: JSON.stringify(event),
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  return {
    decision: result.stdout ? JSON.parse(result.stdout) : undefined,
    stderr: result.stderr,
  };
}

const denial = (reason) => ({
  hookSpecificOutput: {
    hookEventName: 'PreToolUse',
    permissionDecision: 'deny',
    permissionDecisionReason: reason,
  },
});

test('a manager starts agents below its limit', () => {
  const transcript = project({
    main: [managerStart, assistant(MAIN_AGENT_LIMIT - 1)],
  });
  assert.equal(run(transcript, 'Agent').decision, undefined);
});

test('a manager is denied new agents at its limit', () => {
  for (const signal of [managerStart, startSession(undefined), directMerge]) {
    const transcript = project({
      main: [assistant(40_000), signal, assistant(MAIN_AGENT_LIMIT)],
    });
    for (const tool of ['Agent', 'Task'])
      assert.deepEqual(
        run(transcript, tool, {
          input: { description: 'Build the screen', prompt: 'Build it.' },
        }).decision,
        denial(mainReason(MAIN_AGENT_LIMIT)),
        `${tool} after ${JSON.stringify(signal.message.content[0].input)}`,
      );
  }
  assert.match(mainReason(MAIN_AGENT_LIMIT), /context: "fresh"/);
  assert.match(mainReason(MAIN_AGENT_LIMIT), /Anthony's next message/);
});

test('a builder keeps starting agents past the limit', () => {
  // A builder relies on auto-compaction instead of handing off.
  const transcript = project({
    main: [...builderCalls, assistant(MAIN_AGENT_LIMIT + 40_000)],
  });
  assert.equal(
    run(transcript, 'Agent', {
      input: { description: 'Build the screen', prompt: 'Build it.' },
    }).decision,
    undefined,
  );
});

test('a manager starts a verifier at any context', () => {
  const transcript = project({
    main: [managerStart, directMerge, assistant(MAIN_AGENT_LIMIT + 80_000)],
  });
  for (const input of [
    { description: 'Verify PR #683', prompt: 'Prove the fix.' },
    { description: 'Re-check PR #683', prompt: 'Prove the fix.' },
    {
      description: 'Check the change',
      prompt: 'Post a `Verifier verdict:` line.',
    },
  ])
    assert.equal(
      run(transcript, 'Agent', { input }).decision,
      undefined,
      input.description,
    );
});

test('manager calls are a started session or a direct merge', () => {
  assert.equal(isManagerCall('mcp__ccd_session__start_session', {}), true);
  assert.equal(
    isManagerCall('mcp__ccd_session__start_session', { proposal_id: 'p1' }),
    true,
  );
  for (const command of [
    'pnpm run merge:pr 7 --head abc',
    'pnpm -s run merge:pr 7 --head $(git rev-parse HEAD) 2>&1 | tail -3',
    'node scripts/quality/merge-pr.mjs 7 --head abc',
    'pnpm run merge:pr 7 --head a --auto; pnpm run merge:pr 8 --head b',
  ])
    assert.equal(isManagerCall('Bash', { command }), true, command);
  for (const command of [
    'pnpm run -s merge:pr 7 --head abc --auto 2>&1 | tail -3',
    'pnpm run merge:pr 7 --disable-auto',
    "cat > notes.md <<'EOF'\nmerge:pr ran\nEOF",
  ])
    assert.equal(isManagerCall('Bash', { command }), false, command);
  assert.equal(isManagerCall('Read', { command: 'merge:pr 7' }), false);
});

test('the main session reads its newest usage, not an older peak', () => {
  // After a compaction the newest message is small again.
  const transcript = project({
    main: [
      managerStart,
      assistant(190_000),
      { type: 'system' },
      assistant(60_000),
    ],
  });
  assert.equal(run(transcript, 'Agent').decision, undefined);
});

test('a manager over its limit keeps every tool but Agent', () => {
  const transcript = project({ main: [managerStart, assistant(195_000)] });
  for (const tool of [
    'mcp__ccd_session__start_session',
    'SendMessage',
    'Bash',
    'Edit',
    'Read',
  ])
    assert.equal(run(transcript, tool).decision, undefined, tool);
});

test('the main session measures the main transcript, not a subagent', () => {
  const transcript = project({
    main: [managerStart, assistant(30_000)],
    agent: [assistant(SUBAGENT_LIMIT + 50_000)],
  });
  assert.equal(run(transcript, 'Agent').decision, undefined);
  assert.equal(run(transcript, 'Bash').decision, undefined);
});

test('a subagent works below its limit', () => {
  const transcript = project({
    main: [assistant(MAIN_AGENT_LIMIT + 20_000)],
    agent: [assistant(SUBAGENT_LIMIT - 1)],
  });
  for (const tool of ['Bash', 'Edit', 'Agent'])
    assert.equal(
      run(transcript, tool, { inAgent: true }).decision,
      undefined,
      tool,
    );
});

test('a subagent at its limit is denied every tool but its handback', () => {
  // The same in a builder's session, and for a verifier it would start.
  const transcript = project({
    main: [...builderCalls, assistant(20_000)],
    agent: [assistant(SUBAGENT_LIMIT)],
  });
  for (const tool of [
    'Bash',
    'Edit',
    'Read',
    'Agent',
    'SendMessage',
    'mcp__ccd_session__start_session',
  ])
    assert.deepEqual(
      run(transcript, tool, {
        inAgent: true,
        input: { description: 'Verify PR #683' },
      }).decision,
      denial(agentReason(SUBAGENT_LIMIT)),
      tool,
    );
  assert.equal(
    run(transcript, 'SubagentHandback', { inAgent: true }).decision,
    undefined,
  );
});

test('an unreadable or empty transcript allows the call', () => {
  const missing = project({});
  assert.equal(run(missing, 'Agent').decision, undefined);
  assert.match(run(missing, 'Agent').stderr, /allowed, transcript unreadable/);
  assert.equal(run(missing, 'Bash', { inAgent: true }).decision, undefined);

  const locked = project({
    main: [managerStart, assistant(MAIN_AGENT_LIMIT + 1)],
  });
  chmodSync(locked, 0o000);
  assert.equal(run(locked, 'Agent').decision, undefined);

  const noUsage = project({
    main: [managerStart, { type: 'user' }],
    agent: [],
  });
  assert.equal(run(noUsage, 'Agent').decision, undefined);
  assert.equal(run(noUsage, 'Bash', { inAgent: true }).decision, undefined);
});

test('a malformed input allows the call', () => {
  const result = spawnSync('node', [hook], {
    input: 'not json',
    encoding: 'utf8',
  });
  assert.equal(result.status, 0);
  assert.equal(result.stdout, '');
});

test('reads past a long tail and a half-written last line', () => {
  const transcript = project({
    main: [
      managerStart,
      assistant(MAIN_AGENT_LIMIT + 5_000),
      toolResult(3 * 1024 * 1024),
    ],
  });
  writeFileSync(transcript, '{"type":"assistant","message":{"usage":', {
    flag: 'a',
  });
  assert.equal(currentContext(transcript), MAIN_AGENT_LIMIT + 5_000);
  assert.deepEqual(
    run(transcript, 'Agent').decision,
    denial(mainReason(MAIN_AGENT_LIMIT + 5_000)),
  );
});

test('skips synthetic messages that carry zero usage', () => {
  const transcript = project({
    main: [
      assistant(MAIN_AGENT_LIMIT + 1),
      {
        type: 'assistant',
        message: {
          model: '<synthetic>',
          usage: {
            input_tokens: 0,
            cache_read_input_tokens: 0,
            cache_creation_input_tokens: 0,
          },
        },
      },
    ],
  });
  assert.equal(currentContext(transcript), MAIN_AGENT_LIMIT + 1);
});

test('settings run the hook before every tool call', () => {
  const { hooks } = JSON.parse(
    readFileSync(new URL('../../.claude/settings.json', import.meta.url)),
  );
  const command =
    'node "$CLAUDE_PROJECT_DIR/.claude/hooks/context-handoff.mjs"';
  const matchers = hooks.PreToolUse.filter((group) =>
    group.hooks.some((entry) => entry.command === command),
  ).map((group) => group.matcher);
  assert.deepEqual(matchers, ['*']);
});
