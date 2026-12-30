# We're Agents! CLI Events

A dependency-free Node.js library for reading the output of Codex and Claude Code in local tools. Both parsers return the same shape so a dashboard or automation can display a result without handling each provider's event format separately.

## Quick start

Run `npm test` from this directory with Node.js 20 or newer. The example uses synthetic output and needs no CLI account.

```js
import { parseCodexEvents } from 'we-are-agents-events';

const stdout = [
  JSON.stringify({ type: 'thread.started', thread_id: 'example-thread' }),
  JSON.stringify({
    type: 'item.completed',
    item: { type: 'agent_message', text: 'Ready.' },
  }),
  JSON.stringify({ type: 'turn.completed', usage: { output_tokens: 2 } }),
].join('\n');

console.log(parseCodexEvents(stdout));
// {
//   status: 'success', text: 'Ready.', sessionId: 'example-thread',
//   usage: { outputTokens: 2 }
// }
```

Use `parseCodexEvents(stdout)` for one [Codex JSONL invocation](https://developers.openai.com/codex/noninteractive). Use `parseClaudeEvents(stdout)` for one [Claude Code JSON or stream-JSON invocation](https://code.claude.com/docs/en/cli-reference).

- `success` includes assistant text and may include a session ID and observed token counts. Missing counts are omitted.
- `error` indicates a provider error event and returns only the status.
- `incomplete` indicates that the parser found no completion or result event.

Pass only the stdout string for a single invocation. The caller handles the process exit code. Parsers operate in memory, make no network calls and write no files. Assistant text and session IDs can still be sensitive. Use synthetic examples when reporting issues.
