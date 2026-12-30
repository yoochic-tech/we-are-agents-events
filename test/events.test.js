import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCodexEvents, parseClaudeEvents } from '../src/index.js';

const jsonl = (...events) => events.map((event) => JSON.stringify(event)).join('\r\n');

test('Codex returns assistant text, session ID and observed usage', () => {
  const events = jsonl(
    { type: 'thread.started', thread_id: 'example-thread' },
    { type: 'item.completed', item: { type: 'reasoning', text: 'omit this' } },
    { type: 'item.completed', item: { type: 'agent_message', text: 'Hello' } },
    { type: 'item.completed', item: { type: 'command_execution', aggregated_output: 'omit this' } },
    { type: 'item.completed', item: { type: 'agent_message', text: 'World' } },
    { type: 'turn.completed', usage: { input_tokens: 12, cached_input_tokens: 0, output_tokens: 4 } },
  );
  assert.deepEqual(parseCodexEvents('banner\r\n{bad json}\r\n' + events), {
    status: 'success', sessionId: 'example-thread', text: 'Hello\n\nWorld',
    usage: { inputTokens: 12, outputTokens: 4, cachedInputTokens: 0 },
  });
});

test('Codex errors discard partial answers and provider details', () => {
  for (const failure of ['error', 'turn.failed']) {
    assert.deepEqual(parseCodexEvents(jsonl(
      { type: 'thread.started', thread_id: 'example-thread' },
      { type: 'item.completed', item: { type: 'agent_message', text: 'partial' } },
      { type: failure, message: 'untrusted provider details' },
    )), { status: 'error' });
  }
});

test('Claude Code accepts a JSON result or the last result event', () => {
  const result = {
    type: 'result', subtype: 'success', is_error: false, result: 'Hello', session_id: 'example-session',
    usage: { input_tokens: 10, output_tokens: 2, cache_read_input_tokens: 3, cache_creation_input_tokens: 5 },
  };
  const expected = {
    status: 'success', sessionId: 'example-session', text: 'Hello',
    usage: { inputTokens: 10, outputTokens: 2, cachedInputTokens: 3, cacheWriteTokens: 5 },
  };
  assert.deepEqual(parseClaudeEvents(JSON.stringify(result, null, 2)), expected);
  assert.deepEqual(parseClaudeEvents(jsonl(
    { type: 'result', result: 'earlier' }, result, { type: 'system', subtype: 'session_state_changed' },
  )), expected);
});

test('Claude Code withholds results on errors and truncated streams', () => {
  for (const failure of [{ is_error: true }, { subtype: 'error_max_turns' }]) {
    assert.deepEqual(parseClaudeEvents(jsonl(
      { type: 'result', result: 'untrusted provider details', ...failure },
    )), { status: 'error' });
  }
  assert.deepEqual(parseClaudeEvents('{"type":"assistant"}\n{"type":'), { status: 'incomplete' });
});

test('missing completion and invalid usage do not invent output', () => {
  assert.deepEqual(parseCodexEvents(jsonl({ type: 'thread.started', thread_id: 'example' })), {
    status: 'incomplete',
  });
  assert.deepEqual(parseCodexEvents(jsonl({
    type: 'turn.completed', usage: { input_tokens: -1, output_tokens: '2', total_tokens: 8 },
  })), { status: 'success', text: '', usage: { totalTokens: 8 } });
});
