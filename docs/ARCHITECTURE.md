# Architecture

## Integration, not forking

The Workshop's home screen renders its "Make a mod" row with `data-w="ai"` and attaches
a plain `onclick` that calls a private `openMakeMod()`. That function is inside a closure
and is not exposed.

AI Mod Maker+ installs one **capture-phase** listener on `document`:

```js
document.addEventListener("click", (e) => {
  const row = e.target.closest('[data-w="ai"]');
  if (!row || !gameList().contains(row)) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  openPlus();
}, true);
```

Capture runs before the target's `onclick`, so the stock screen never opens. No Workshop
source is changed, and no new menu row is added. The back button returns to
`FL_WORKSHOP.open()`.

On first use it reads the stock maker's saved chat from `fl-ws-ai/kv/chat`, plus
`fl-ws-ai-model` and `fl-ws-ai-theme`, so the player keeps their context.

## Single-file build

The source is split into ten numbered files in `src/parts/`. They share one IIFE scope;
`scripts/build.mjs` concatenates them into `dist/ai-mod-maker-plus.js`. A custom mod is
one file, so the split is only for development.

Later parts rely on function hoisting, and `boot()` at the end waits for the game UI
before touching DOM. `window.AI_MOD_MAKER_PLUS.internals` exposes pure helpers for tests.

## Neutral message format

Provider adapters convert to and from:

```js
{ role: "user",      content, images: [dataUrl, ...] }
{ role: "assistant", content, toolCalls: [{id, name, args}] }
{ role: "tool",      toolCallId, name, content, isError }
```

System prompt is a separate option. Tool schema is `{name, description, parameters}`
(JSON Schema). Adapters:

- OpenAI-compatible: `/chat/completions`, `Authorization: Bearer`, SSE `delta.*`
- Anthropic: `/messages`, `x-api-key`, `anthropic-dangerous-direct-browser-access`,
  content blocks and `input_json_delta`
- Gemini: `/models/<id>:streamGenerateContent?alt=sse&key=`, parts and `functionCall`

Streaming responses are parsed by a shared SSE reader. Non-streaming calls reuse the
same parsers with `stream:false`; this is what planner/reviewer/repair use.

## Tool loop

`allToolDefs()` merges local tools with connected MCP tools, mapping names to
`mcp__<server>__<tool>` and recording the reverse map in `S.toolMap`. During a write:

1. send conversation + tools
2. if the model returns tool calls, execute them (approval may prompt)
3. append assistant + tool results and call again
4. stop after a final answer or 8 rounds / 20 tool calls

## Reasoning pipeline

`Fast` skips planning. `Plan` inserts a JSON plan before writing. `Deep` additionally
runs a reviewer on the generated code, merges its issues with static findings, and does
one repair call when the verdict is `fix`. Plans, reviews, thinking and tool logs are
stored on the assistant message and rendered as `<details>` cards.

## Resume checkpoints

`chat.resume` is a JSON checkpoint written before every model call and after every stage:

- `stage`: `plan`, `write`, `review`, `repair` or `done`
- `plan`, `prose`, `code`, `review`, `toolLog`, `reasoning`
- `messages`: neutral tool-loop history, kept until the file is extracted
- `system`, `request`, `mode`, `providerId`, `model`, `rounds`

`toolLoop` saves before each round and after each tool round. A failure during a stream
therefore redoes only that round; completed tool results and the plan are reused. On reload,
the checkpoint is read from IndexedDB, the chat shows **Continue**, and `runTurn` starts at
`stage` instead of the beginning. The error placeholder is removed on resume. A normal new
message clears the checkpoint.

## Storage

IndexedDB `aipp-store` version 1:

- `kv` — key `"config"` (API keys and MCP tokens live here)
- `chats` — keyPath `id`, capped at `cfg.maxChats`

`localStorage` holds only the active chat id and a small fallback config/chat list if
IndexedDB is unavailable. Exports strip keys by default.

## Rendering

Everything renders inside `#sList` with an `aipp` class and per-theme CSS variables.
The composer is a sibling `#aippHost` appended to `#screen`, matching the stock maker's
approach so scrolling and the slide animation cannot cover it. Clicks are delegated from
`document` so both `#sList` and `#aippHost` work.

## Tests

- `test/unit.mjs` runs the built file in a Node VM with a minimal DOM stub and checks
  code extraction, validation, diffing, JSON parsing and all three message converters.
- `test/harness.html` runs the full flow in a browser with fake fetch responses.
  `node test/serve.mjs` serves it at `http://localhost:8900/test/harness.html` so the
  harness can load `../dist/ai-mod-maker-plus.js`.
