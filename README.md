# AI Mod Maker+

A standalone AI mod-making mod for **NaBlooLife Overhaul**. The game's own maker is now
disabled upstream, so this mod brings it back as an independent feature: it adds its own
**AI Mod Maker+** row to the Main Menu and opens a full chat that plans, writes, reviews and
installs mods. It does not edit `workshop.js`, `game.html`, or any game file. (If the Workshop
ever re-adds its Make a mod row, that row opens this maker too.)

Built and tested against the current NaBlooLife Overhaul (`scripts/tools/workshop.js?v=19`).

## Features

| Feature | What it does |
|---|---|
| Stock layout | Keeps the original DM-style chat: bubbles, avatar, timestamps, model picker, seven themes, wallpapers, emoji / file / photo / sticker bar. |
| BYOK | 12 provider presets and unlimited provider profiles. Keys stay on the device; no key is shipped or read from the game. |
| Standalone entry | Own **AI Mod Maker+** Main Menu row (Custom Mods section), proper on/off lifecycle via `MOD_SOURCES.register`, and a legacy hook if the Workshop row returns. |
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
4. Open **Main Menu → AI Mod Maker+**.

This mod needs the game's mod loader (`FL_MODS_USER`, `MOD_SWITCH`) but not the Workshop's
maker, which is now disabled upstream. It never reads the game's shipped keys.

## Providers

## Providers (BYOK only)

Presets: LiteRouter, UnoRouter, OpenRouter, OpenAI, Anthropic, Google Gemini, Groq, DeepSeek,
Mistral, Ollama, LM Studio, and any OpenAI-compatible endpoint.

Each profile has its own name, key, base URL, model, and headers. Add as many as you want
(two OpenRouter keys, a work and personal account, a local Ollama server, …) and switch
between them.

**No model ids are bundled.** After adding a key, press **Fetch models** and pick one, or type
the id your provider documents. There is no built-in/stock key fallback: the game's maker was
disabled upstream and its UnoRouter key no longer works, so this mod never reads game keys.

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

- NaBlooLife Overhaul current game (`scripts/tools/workshop.js?v=19` and the mod loader).
- Standalone entry is its own **AI Mod Maker+** menu row; the legacy `[data-w="ai"]` capture
  hook only matters if the Workshop re-adds that row.
- Browser only. No server component for the mod itself.

## Changelog

See [CHANGELOG.md](CHANGELOG.md) for the full history and
[RELEASE_NOTES.md](RELEASE_NOTES.md) for ready-to-publish notes.

## License

GNU General Public License v3.0-only for this add-on. NaBlooLife, the Workshop, and their original code belong to their
respective authors. See [NOTICE.md](NOTICE.md).
