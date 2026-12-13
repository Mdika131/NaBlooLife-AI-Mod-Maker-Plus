# AI Mod Maker+

A standalone add-on for **NaBlooLife Overhaul** that upgrades the Workshop's existing
**Make a mod** chat. It does not edit `workshop.js`, `game.html`, or any game file, and it
does not add a menu row: tapping Workshop → **Make a mod** opens this maker in its place.

Built and tested against the current NaBlooLife Overhaul Workshop
(`scripts/tools/workshop.js?v=18`).

## Features

| Feature | What it does |
|---|---|
| Stock layout | Keeps the original DM-style chat: bubbles, avatar, timestamps, model picker, seven themes, wallpapers, emoji / file / photo / sticker bar. |
| BYOK | 12 provider presets and unlimited provider profiles. Keys stay on the device; no key is shipped. |
| Workshop stock | A separate, read-only profile uses the LiteRouter key the Workshop already ships with, read at runtime from the loaded game script. The 36 LiteRouter stock ids are listed (default first); UnoRouter stock models are no longer offered because their owner disabled that key. BYOK UnoRouter still works with your own key. |
| Custom system prompt | Editable prompt with Balanced / Strict / UI-first / Minimal / Blank presets, saved presets, and `{{API}}`, `{{PLAN}}`, `{{TOOLS}}`, `{{DATE}}`. |
| Chain-of-thought | **Fast** (one call), **Plan** (plan → code), **Deep** (plan → code → review → repair). Plans, reviews and thinking are shown as collapsible cards. |
| MCP | Streamable HTTP servers, paginated `tools/list`, `tools/call`, approval prompts, tool logs. Built-in local tools for API lookup, validation, installed mods, and Live Code files on any device. |
| Streaming | Live answers with a Stop button. OpenAI-compatible, Anthropic and Gemini wire formats. |
| Resume | Plan, tool rounds, code, review and repair are checkpointed. After a network drop, reload or Stop, **Continue** resumes from the last completed stage; **Discard** throws it away. |
| Chat history | Multiple conversations in IndexedDB, auto-titles, search, export/import, and one-time import of the stock maker's old chat. |
| Code actions | Install, copy, download, "Improve", static validation, before/after diff after a repair. |
| Chat-only models | Image generators are filtered from every list; vision / image-to-text chat models stay. |
| Native reasoning | Optional OpenRouter effort, Anthropic thinking and Gemini thinking, shown in a "Thinking" card. |
| Themed scrollbars | Thin scrollbars using the active stock palette. |

## Install

1. In the game: **Settings → Custom Mod Sources → Pick a .js file**.
2. Pick `dist/ai-mod-maker-plus.js`.
3. Turn the source on.
4. Open **Workshop → Make a mod**.

The Workshop itself must already be installed — this add-on uses `FL_WORKSHOP`,
`FL_MODS_USER` and the game's UI globals.

## Providers

### Workshop stock (no key needed)

The **Workshop stock** profile reads `AI_KEY_L` from the already-loaded
`scripts/tools/workshop.js` at runtime. It is scrambled in the game with its own `_d()`
routine, so the add-on decodes it the same way, in memory. The key and endpoint are
read-only and hidden in the UI; they are never written to IndexedDB, exports, or this
repository. If the active profile has no key, sending falls back to this profile.

**LiteRouter is the default** (`l:deepseek-v4.1-flash:free`). Model ids that start with
`l:` are sent to `https://api.literouter.com/v1` with the LiteRouter key and the prefix is
stripped. **UnoRouter stock models are no longer offered**: their owner disabled the shipped
UnoRouter key, so those ids return 401. BYOK UnoRouter with your own key is unaffected.

This relies on the keys the Workshop ships publicly. If you would rather not use them, pick
any BYOK profile instead.

### BYOK

Presets: LiteRouter, UnoRouter, OpenRouter, OpenAI, Anthropic, Google Gemini, Groq, DeepSeek,
Mistral, Ollama, LM Studio, and any OpenAI-compatible endpoint.

Each profile has its own name, key, base URL, model, and headers. Add as many as you want
(two OpenRouter keys, a work and personal account, a local Ollama server, …) and switch
between them. The BYOK routers and the Workshop stock profile are intentionally separate.

No non-stock model ids are bundled. After adding a key, press **Fetch models** and pick one,
or type the id your provider documents. Only the Workshop stock profile keeps an explicit
model list, because that list is part of the game.

## Reasoning modes

- **Fast** — one call. Cheapest, least reliable.
- **Plan** — a short plan (APIs, steps, risks) before the file.
- **Deep** — plan, write, static check, model review, then one repair round. Roughly 3–4×
  the tokens of Fast.

## Live Code on any device

When [Live Code](https://github.com/Mdika131/NaBlooLife-Live-Code) is installed in the same
game page, AI Mod Maker+ automatically gets `live_code_*` tools: status, file list, read,
write, run and console. They use Live Code's on-device files, so this works on a phone, in
a browser tab or in an installed app with **no bridge, Node server or token**. Write and
run tools still ask for approval. If Live Code is not installed, the tools return a clear
message instead of failing silently.

Toggle the built-in tools under **Settings → Tools → Built-in tools**.

## MCP

Add a server under **Settings → Tools → Add MCP server**. Transport is Streamable HTTP
(JSON-RPC 2.0 over POST), including SSE responses and `Mcp-Session-Id`.

Because this runs in a browser, the server must allow CORS from the game's origin and
expose `Mcp-Session-Id` / `MCP-Protocol-Version` headers. See [docs/MCP.md](docs/MCP.md)
and [examples/mcp-server.mjs](examples/mcp-server.mjs).

Tool names are mapped to `mcp__<server>__<tool>`. Leave every tool checkbox unchecked to
allow all tools from a server. Tool calls prompt before running unless auto-approved.

## Safety and privacy

- Keys and MCP tokens are stored in **IndexedDB**, not encrypted. A script on the same page
  can read them. Use keys with a spending limit that you can revoke.
- Keys go only to the provider URL shown in Settings.
- Exports strip keys and tokens unless you deliberately include them. The Workshop stock
  key is always stripped.
- Generated mods are not sandboxed. Install runs static checks; read the code first.
- A mod runs with the same access as the game. Only install code you trust.

## Build

No dependencies. Node 20+.

```
npm run build    # concat src/parts/*.js -> dist/ai-mod-maker-plus.js
npm test         # build + syntax check + unit tests
```

The source is split into ten numbered files in `src/parts/` and concatenated into one
single-file mod. `dist/ai-mod-maker-plus.js` is the file you install.

## Test

```
npm run test:harness   # http://localhost:8900/test/harness.html
```

The harness stubs the game UI, the Workshop row, a model and an MCP server. It verifies
the existing row opens this maker, that the stock screen is not opened, that plan + MCP
tool calls run, and that Install works.

For the real game, keep a shallow clone **outside this repository** (a sibling folder) and
serve it in place:

```
git clone --depth 1 https://github.com/LordCrazyerOfLife/NaBlooLife-Overhaul.git ../NaBlooLife-Overhaul
npm run test:real      # http://localhost:8899/game.html
```

`GAME_ROOT` can point at another location. The server streams files; it never copies them,
and it refuses paths inside a repo, worktree, `.opencode` folder, temp, or `C:`.

## Repository layout

```
src/parts/            source, concatenated in numeric order
dist/                 the single installable file
scripts/build.mjs     build
test/unit.mjs         pure-function tests
test/harness.html     browser harness + fake game
test/serve.mjs        serves the harness
test/real-server.mjs  optional real-game server + mock provider/MCP
docs/                 architecture and MCP notes
```

## Compatibility

- NaBlooLife Overhaul with the current Community Workshop (`scripts/tools/workshop.js`).
- It hooks the existing `[data-w="ai"]` row in `sList`; if the Workshop renames that row,
  this add-on needs a small update.
- Browser only. No server component for the add-on itself.

## Changelog

See [CHANGELOG.md](CHANGELOG.md) for the full history and
[RELEASE_NOTES.md](RELEASE_NOTES.md) for ready-to-publish notes.

## License

GNU General Public License v3.0-only for this add-on. NaBlooLife, the Workshop, and their original code belong to their
respective authors. See [NOTICE.md](NOTICE.md).
