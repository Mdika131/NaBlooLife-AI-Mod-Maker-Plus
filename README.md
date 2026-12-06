# AI Mod Maker+

A standalone add-on for **NaBlooLife Overhaul** that upgrades the Workshop's existing
"Make a mod" chat. It does **not** edit `workshop.js`, `game.html`, or any game file.

Tapping Workshop → **Make a mod** opens this maker instead of the stock one. No extra
menu row is added.

## What it adds

| Feature | What it does |
|---|---|
| BYOK | 11 provider presets and unlimited provider profiles (two OpenRouter keys, a work and personal account, etc.). Keys stay on your device; no key is shipped. |
| Stock models | All 15 models from the game's original maker stay in a separate, labelled "Stock models from the game" group. A **Workshop stock** profile reads the key from the loaded `workshop.js` at runtime, so those models work with no BYOK setup. The key is never copied into this repo. |
| Chat-only models | Image generators are filtered out of every model list; vision / image-to-text chat models and image attachments still work. |
| Custom system prompt | Editable prompt with Balanced / Strict / UI-first / Minimal / Blank presets, your own saved presets, and `{{API}}`, `{{PLAN}}`, `{{TOOLS}}`, `{{DATE}}` variables. |
| Chain-of-thought | **Fast** (one call), **Plan** (plan → code), **Deep** (plan → code → review → repair). Plans and reviews are shown as collapsible cards. |
| MCP | Add Streamable HTTP MCP servers. Their tools become model tools; calls are logged and can require approval. Built-in local tools for API lookup, code checks and installed mods. |
| Streaming | Live answers with a Stop button; works with OpenAI-compatible, Anthropic and Gemini endpoints. Scrollbars follow the active stock theme. |
| Chat history | Multiple conversations in IndexedDB, auto-titles, search, export/import, and one-time import of the stock maker's old chat. |
| Code actions | Install, copy, download, "Improve this", static validation, before/after diff after a repair. |
| Provider-native reasoning | Optional OpenRouter reasoning, Anthropic thinking, Gemini thinking, shown in a "Thinking" card. |

## Install

1. In the game: **Settings → Custom Mod Sources → Pick a .js file**.
2. Pick `dist/ai-mod-maker-plus.js` from this folder.
3. Turn the source on, then open **Workshop → Make a mod**.
4. In the new maker, open **⚙ → Provider**, pick a provider and paste your key.

The Workshop itself must already be installed — this add-on uses
`FL_WORKSHOP` and `FL_MODS_USER` from the game.

## Providers and the stock key

- **Workshop stock models** is a separate, read-only profile. Its endpoint and key come from the
  loaded `scripts/tools/workshop.js` at runtime; neither can be edited or revealed in the UI, and
  the key is never written to IndexedDB or exports. If the active profile has no key, sending falls
  back to this profile.
- **UnoRouter** (and every other preset) is a normal BYOK profile. Its key, endpoint and model list
  are yours and are separate from the Workshop stock profile. Only the models cached for that
  profile are listed.
- Image generators (`dall-e`, `flux`, `stable-diffusion`, etc.) are filtered out everywhere.
  Vision / image-to-text chat models stay available, and image attachments still work.

## Keys and safety

- Keys and MCP tokens are stored in **IndexedDB**, not encrypted. Anything running on
  the page can read them. Use a key with a low spending limit that you can revoke.
- The key is sent only to the provider URL shown in Settings.
- The add-on deliberately does **not** copy the Workshop's shipped API key.
- Keys and tokens are excluded from exports unless you export the raw settings object.
- MCP servers have whatever powers you give them. A tool call shows the server, tool
  name and arguments before it runs unless you allow it once or always.
- Generated mods are not sandboxed. They can change the save and the page. The Install
  button runs static checks, but you should read the code first.

## Reasoning modes

- **Fast** — one call, cheapest.
- **Plan** — the model writes a short plan (APIs, steps, risks) before the file.
- **Deep** — plan, write, static check, model review, then one repair round if needed.
  Uses roughly 3–4× the tokens of Fast.

## MCP

Add a server under **⚙ → Tools → Add MCP server**. The transport is Streamable HTTP
(JSON-RPC 2.0 over POST):

- `initialize`, `notifications/initialized`, `tools/list`, `tools/call`
- Session id from `Mcp-Session-Id` is echoed back on later calls
- SSE responses are supported

Because this runs inside a browser, the server must allow CORS from the game's origin
and expose `Mcp-Session-Id` / `MCP-Protocol-Version` headers. See
[docs/MCP.md](docs/MCP.md) and the small example server in
[examples/mcp-server.mjs](examples/mcp-server.mjs).

MCP tool names are mapped to `mcp__<server>__<tool>` for the model. Leave every tool
checkbox unchecked to allow all tools from a server.

## Files

```
src/parts/00-head.js        constants, config, state
src/parts/10-storage.js     IndexedDB, chat history, legacy import
src/parts/20-prompts.js     system prompt, presets, planner/critic prompts
src/parts/30-providers.js   OpenAI-compatible / Anthropic / Gemini adapters
src/parts/40-mcp.js         Streamable HTTP MCP client
src/parts/50-tools.js       local tools, validation, install
src/parts/60-engine.js      plan → write → review → repair
src/parts/70-ui-base.js     CSS, chat, composer
src/parts/75-ui-panels.js   settings, models, chats, MCP editor, events
src/parts/90-tail.js        boot and internals
dist/ai-mod-maker-plus.js   the single file you install
test/                       browser harness + VM unit tests
vendor/                     read-only reference copies, not committed
```

## Develop

```
node scripts/build.mjs       # concat parts -> dist + test copy
node --check dist/ai-mod-maker-plus.js
node test/unit.mjs           # pure-function tests
```

Open `test/harness.html` in a browser to run the end-to-end test: it stubs the game UI,
the Workshop row, a fake model and a fake MCP server. It verifies that the existing row
opens the enhanced maker, that the stock screen is *not* opened, that a plan and MCP
tool call happen, and that Install works.

## Real-condition test

The add-on was tested against the actual game served locally. To repeat it, keep a shallow
clone of the game on the same drive (not `C:`), e.g.:

```
git clone --depth 1 https://github.com/LordCrazyerOfLife/NaBlooLife-Overhaul.git F:\Dev\NaBlooLife\NaBlooLife-Overhaul
```

Then start the local game + controlled provider/MCP server:

```
node test/real-server.mjs          # http://localhost:8899/game.html
```

Set `GAME_ROOT` if the clone lives elsewhere. Install `dist/ai-mod-maker-plus.js` through
Settings → Custom Mod Sources, then open Workshop → Make a mod. The server logs requests
with keys masked and serves mock OpenAI / Anthropic / Gemini / MCP endpoints at `/mock/*`
and `/mcp`.

## Status

Unofficial add-on. Built and tested against the current NaBlooLife Overhaul Workshop
(`workshop.js?v=9`). It hooks public DOM/global behavior only; if the Workshop changes
the `data-w="ai"` row, this mod will need a small update.

## License

MIT for this add-on only. NaBlooLife, the Workshop and their original code belong to
their respective authors. See [NOTICE.md](NOTICE.md).
