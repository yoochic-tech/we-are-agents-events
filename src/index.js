const commonUsageFields = {
  inputTokens: 'input_tokens',
  outputTokens: 'output_tokens',
  totalTokens: 'total_tokens',
};

const codexUsageFields = { ...commonUsageFields, cachedInputTokens: 'cached_input_tokens' };
const claudeUsageFields = {
  ...commonUsageFields,
  cachedInputTokens: 'cache_read_input_tokens',
  cacheWriteTokens: 'cache_creation_input_tokens',
};

function readJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

function* readEvents(stdout) {
  for (const line of stdout.split('\n')) {
    if (!line.trimStart().startsWith('{')) continue;
    const event = readJson(line);
    if (event) yield event;
  }
}

function success(text, sessionId, usage, fields) {
  const result = { status: 'success', text: text.trim() };
  if (typeof sessionId === 'string' && sessionId.length > 0) result.sessionId = sessionId;

  const counts = {};
  for (const [target, source] of Object.entries(fields)) {
    const count = usage?.[source];
    if (Number.isSafeInteger(count) && count >= 0) counts[target] = count;
  }
  if (Object.keys(counts).length > 0) result.usage = counts;
  return result;
}

/** Normalize the stdout from one Codex exec --json invocation. */
export function parseCodexEvents(stdout) {
  let sessionId;
  let completedTurn;
  const messages = [];

  for (const event of readEvents(stdout)) {
    switch (event.type) {
      case 'thread.started':
        sessionId = event.thread_id;
        break;
      case 'item.completed':
        if (event.item?.type === 'agent_message' && typeof event.item.text === 'string') {
          messages.push(event.item.text);
        }
        break;
      case 'error':
      case 'turn.failed':
        return { status: 'error' };
      case 'turn.completed':
        completedTurn = event;
        break;
    }
  }

  if (!completedTurn) return { status: 'incomplete' };
  return success(messages.join('\n\n'), sessionId, completedTurn.usage, codexUsageFields);
}

/** Normalize the stdout from a Claude Code JSON or stream-json invocation. */
export function parseClaudeEvents(stdout) {
  let result = readJson(stdout);
  if (result?.type !== 'result') {
    result = undefined;
    for (const event of readEvents(stdout)) {
      if (event.type === 'result') result = event;
    }
  }

  if (!result) return { status: 'incomplete' };
  if (result.is_error === true || (typeof result.subtype === 'string' && result.subtype.startsWith('error'))) {
    return { status: 'error' };
  }
  const text = typeof result.result === 'string' ? result.result : '';
  return success(text, result.session_id, result.usage, claudeUsageFields);
}
