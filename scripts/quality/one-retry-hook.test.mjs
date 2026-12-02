import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  earlierCommands,
  output,
  reopenReason,
  reopens,
  rerunIds,
  rerunReason,
} from '../../.claude/hooks/one-retry.mjs';

const hook = fileURLToPath(
  new URL('../../.claude/hooks/one-retry.mjs', import.meta.url),
);

// A transcript line for one assistant Bash call.
const call = (id, command) =>
  JSON.stringify({
    type: 'assistant',
    message: {
      content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }],
    },
  });

const transcriptWith = (...lines) => {
  const path = join(mkdtempSync(join(tmpdir(), 'one-retry-')), 't.jsonl');
  writeFileSync(path, `${lines.join('\n')}\n`);
  return path;
};

const event = (command, transcript_path, extra = {}) => ({
  tool_name: 'Bash',
  tool_input: { command },
  tool_use_id: 'toolu_now',
  transcript_path,
  ...extra,
});

const decision = (result) =>
  result?.hookSpecificOutput?.permissionDecision ?? 'allow';

test('reopening a PR is always denied', () => {
  for (const command of [
    'gh pr reopen 7',
    'gh pr close 7 && gh pr reopen 7',
    'cd x; gh pr reopen 7 --comment retry',
    '/opt/homebrew/bin/gh pr reopen 7',
  ]) {
    assert.equal(reopens(command), true, command);
    assert.equal(
      output(event(command)).hookSpecificOutput.permissionDecisionReason,
      reopenReason,
    );
  }
  for (const command of [
    'gh pr view 7',
    'gh pr close 7',
    'echo "gh pr reopen 7"',
    "git commit -m 'never gh pr reopen'",
  ])
    assert.equal(reopens(command), false, command);
});

test('the run ids of each rerun are read from the command', () => {
  assert.deepEqual(rerunIds('gh run rerun 123 --failed'), ['123']);
  assert.deepEqual(rerunIds('gh run rerun --failed 9 && gh run rerun 10'), [
    '9',
    '10',
  ]);
  assert.deepEqual(rerunIds('gh run rerun'), ['']);
  assert.deepEqual(rerunIds('gh run view 123 --log-failed'), []);
  assert.deepEqual(rerunIds('cat <<EOF\ngh run rerun 5\nEOF'), []);
});

test('a first rerun is allowed and a second of the same run is denied', () => {
  const path = transcriptWith(
    call('toolu_1', 'gh run rerun 123 --failed'),
    call('toolu_2', 'gh run view 456'),
    '{not json',
  );
  assert.equal(
    decision(output(event('gh run rerun 456 --failed', path))),
    'allow',
  );
  const denied = output(event('gh run rerun 123 --failed', path));
  assert.equal(decision(denied), 'deny');
  assert.equal(
    denied.hookSpecificOutput.permissionDecisionReason,
    rerunReason('123'),
  );
  // The call being checked never counts against itself.
  const self = transcriptWith(call('toolu_now', 'gh run rerun 789'));
  assert.equal(decision(output(event('gh run rerun 789', self))), 'allow');
});

test('a rerun quoted or in a heredoc earlier is not a rerun', () => {
  const path = transcriptWith(
    call('toolu_1', "echo 'gh run rerun 123'"),
    call('toolu_2', 'cat > note.md <<EOF\ngh run rerun 123\nEOF'),
  );
  assert.deepEqual(earlierCommands(readFileSync(path, 'utf8')).length, 2);
  assert.equal(decision(output(event('gh run rerun 123', path))), 'allow');
});

test('a subagent reads its own transcript', () => {
  const main = transcriptWith(call('toolu_1', 'gh run rerun 1'));
  const read = (path) => {
    assert.match(path, /subagents\/agent-abc\.jsonl$/);
    return '';
  };
  assert.equal(
    decision(output(event('gh run rerun 1', main, { agent_id: 'abc' }), read)),
    'allow',
  );
});

test('the hook allows anything else and never fails a call', () => {
  assert.equal(output({ tool_name: 'Read', tool_input: {} }), undefined);
  assert.equal(output(event('gh pr checks 7')), undefined);
  assert.equal(output(event('gh run rerun 1')), undefined);
  for (const input of [
    'not json',
    JSON.stringify(event('gh run rerun 1', '/no/such/file')),
  ])
    assert.equal(execFileSync('node', [hook], { input, encoding: 'utf8' }), '');
  const path = transcriptWith(call('toolu_1', 'gh run rerun 1'));
  const out = execFileSync('node', [hook], {
    input: JSON.stringify(event('gh run rerun 1', path)),
    encoding: 'utf8',
  });
  assert.equal(JSON.parse(out).hookSpecificOutput.permissionDecision, 'deny');
});

test('settings run the hook before every Bash call', () => {
  const settings = JSON.parse(
    readFileSync(
      new URL('../../.claude/settings.json', import.meta.url),
      'utf8',
    ),
  );
  const command = 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/one-retry.mjs"';
  const matchers = settings.hooks.PreToolUse.filter((entry) =>
    entry.hooks.some((hook) => hook.command === command),
  ).map((entry) => entry.matcher);
  assert.deepEqual(matchers, ['Bash']);
});
