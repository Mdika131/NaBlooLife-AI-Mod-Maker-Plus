# Agent guide — AI Mod Maker+

This repository is a standalone add-on for **NaBlooLife Overhaul**. It is not the game and
does not contain game code. Read this before changing anything.

## What this project is

- A single installable file, `dist/ai-mod-maker-plus.js`, loaded as a Custom Mod Source.
- The game's own maker is disabled upstream, so this is a **standalone** mod: it adds its own
  **AI Mod Maker+** Main Menu row and must not edit `workshop.js`, `game.html`, or any game file.
  Keep the legacy Workshop-row capture hook only as a fallback.
- The UI deliberately reuses the stock maker's Instagram-style layout, its seven themes,
  its wallpapers, and its composer.
- Providers (BYOK only, no bundled keys or model ids): LiteRouter, UnoRouter, OpenRouter,
  OpenAI, Anthropic, Gemini, Groq, DeepSeek, Mistral, Ollama, LM Studio, custom.
- Reasoning modes: Fast, Plan, Deep (plan → write → review → repair).
- Resume: `chat.resume` checkpoints the plan, tool rounds, code and review; **Continue** resumes from the last completed stage after a stop, error or reload.
- MCP: Streamable HTTP, client-side, with approval prompts.
- Chat-only model lists: filter out image generators, keep vision/image-to-text models.

## Repository layout

```
src/parts/        ten source files, concatenated in numeric order
dist/             the single installable file (committed)
scripts/build.mjs build: concat parts -> dist
test/unit.mjs     pure-function tests in a Node VM
test/harness.html browser harness with fake game + fake provider
test/serve.mjs    serves the repo for the browser harness
test/real-server.mjs  optional real-game server + mock provider/MCP
docs/             architecture, MCP notes
AGENTS.md         this file
```

## Commands

```
npm run build        # source parts -> dist/ai-mod-maker-plus.js
npm test             # build + syntax check + unit tests
npm run test:harness # serve http://localhost:8900/test/harness.html
npm run test:real    # real game clone + mock provider/MCP on :8899
```

No dependencies. Node 20+ for `import.meta.dirname`.

## Rules

### Do not copy the game

- The game clone must live outside this repository, as a sibling folder, and be served in
  place. Never vendor, copy, archive, pack, snapshot, or commit game files.
- Never put it in this repo, any git worktree, any `.opencode` folder, a temp directory, or
  the system drive.
- `test/real-server.mjs` streams files from `GAME_ROOT` and refuses paths inside a repo,
  worktree, `.opencode`, temp, or `C:`. Keep that guard.
- Do not add game assets to `vendor/`, `dist/`, `test/`, or `examples/`.

### Do not ship secrets

- Never commit API keys, MCP tokens, `.dev.vars`, request logs, or IndexedDB dumps.
- This mod is BYOK-only. Never read, decode, or store the game's shipped keys; there is no
  stock profile and no built-in fallback key.
- User keys stay in IndexedDB. Exports strip keys and tokens by default.

### Do not hardcode models

- **No model ids are bundled at all.** The game's maker is disabled upstream, so there is no
  stock list to mirror. Every provider preset starts with `model: ""` and `models: []`.
  Models come from `fetchModels()` or from the player typing an id.
- Do not add provider-specific default model ids or model-name checks. Capability settings
  must be opt-in (for example native reasoning), not keyed to a model name.

### Keep the stock experience

- This is a standalone mod now: its entry point is its own **AI Mod Maker+** Main Menu row
  (`MOD_SWITCH.menuRow("aippRow", 5, ...)`), re-inserted on every `openMainMenu`. Keep the
  legacy `[data-w="ai"]` capture hook only as a fallback if the Workshop row returns.
- Register the proper lifecycle with `MOD_SOURCES.register({on, off})`: `off` must remove
  hooks/row/UI (see `stopHooks`/`removeHooks`), `on` must restore them without a reload.
- Reuse the stock classes (`ig-*`), themes, wallpapers, emoji/sticker bar, and model picker
  behaviour. New controls should use the same CSS variables and visual language.
- **BYOK only.** Never read, decode, or store the game's shipped keys, and never recreate a
  stock profile. Models come from `fetchModels()` or the player typing an id.
- Image generators are filtered everywhere; vision models stay.

### Safety

- Never execute generated code inside the tester. Validate statically.
- Install only through `FL_MODS_USER.add` / `inject`, after static checks.
- Keep the generated prompt rules: one complete IIFE, `typeof` guards, clamped stats, no
  `fetch`, `eval`, `new Function`, `document.write`, or external scripts.

### Before committing

- `npm test` passes.
- `npm run test:harness` passes (`ALL TESTS PASSED`).
- No key/token data in `git diff`.
- `dist/ai-mod-maker-plus.js` is rebuilt from `src/parts/`.
- If you touched the UI, re-check the header order (palette then gear at the far right).

## Release checklist

1. Bump `VERSION` in `src/parts/00-head.js` and `package.json`.
2. Update `CHANGELOG.md` and `RELEASE_NOTES.md`.
3. `npm test`.
4. Commit `src/`, `dist/`, docs, and tests together.
5. Tag `vX.Y.Z`.
6. Publish the `RELEASE_NOTES.md` text and attach `dist/ai-mod-maker-plus.js` to the GitHub release.
