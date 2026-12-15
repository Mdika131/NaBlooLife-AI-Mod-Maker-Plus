# Changelog

All notable changes to **AI Mod Maker+** are documented here.

The project follows [Semantic Versioning](https://semver.org/). The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [1.3.1] — 2026-12-15

### Fixed

- **Lost final streaming chunk.** SSE responses that end without a trailing blank line had
  their last chunk discarded, which could make a reply arrive empty or cut off. The tail is
  now flushed (regression-tested).
- **Unsupported provider parameters no longer kill the turn.** Stream-unsupported endpoints
  retry non-streaming, temperature/thinking rejections retry once without them, and
  `max_tokens`/context-too-large errors retry with a halved output budget.
- **Context budget adapts to the model.** When `/models` metadata reports a context size,
  history is capped to fit it instead of silently overflowing small free models.
- **First-run setup no longer fails mid-turn.** Sending with no key or no model opens
  Settings → Provider with an explanation and keeps your draft/attachments, instead of
  posting the message and erroring.

## [1.3.0] — 2026-12-13

The game disabled its own maker (row hidden upstream; UnoRouter stock key rejected), so
AI Mod Maker+ becomes a fully standalone mod.

### Added

- **Own Main Menu entry.** An **AI Mod Maker+** row in the Custom Mods section
  (`MOD_SWITCH.menuRow`, order 5), re-inserted on every menu open. Works with no Workshop
  maker present. The legacy Workshop-row capture hook remains as a fallback.
- **Proper on/off lifecycle.** Registers with `MOD_SOURCES.register({on, off})`: toggling the
  source in Settings removes/restores the row and UI without a reload (verified in-game).
- **Diagnostics copy** on error bubbles (version, stage, provider/model — never secrets).
- **Message operations:** edit/delete your own messages (branching), regenerate replies,
  rename chats; chat search now matches message content.
- **Tool-argument validation** against each tool's JSON schema before approval/execution,
  with instructive errors the model can correct (per Anthropic/OpenAI tool-use guidance).
- **Structured-stage retry:** planner/reviewer JSON is retried once with an explicit
  “return only JSON” correction when the first reply does not parse.
- **History compaction:** messages dropped by the token budget are summarised as a compact
  list of earlier requests instead of vanishing silently.
- Modal Escape-to-close and initial focus; open cards and list focus survive streaming.

### Changed (breaking for stock users)

- **BYOK-only. The Workshop stock profile is removed**, along with every bundled stock model
  id and the runtime key decoding. Saved `stock-workshop` profiles are dropped on merge and
  their chats are remapped to the active BYOK profile. Add your own key and fetch models.
- Back navigation returns to the Main Menu (or the Workshop only when opened from its row).

### Fixed

- MCP SSE reads stop once the matching response arrives; `structuredContent` is surfaced;
  tool listing follows up to 50 pages.
- Tool approvals are bound to the exact tool and stored separately from the offered-tool
  list; sensitive local reads prompt; Live Code writes/runs are validated with content-aware
  approval.
- Installs are smoke-tested in a sandboxed iframe (network disabled) before injecting.
- Imports are sanitised/capped; chat export warns about included content; the
  Remember-keys toggle is exposed.

## [1.2.5] — 2026-12-13

### Fixed

- **Per-chat model is honoured.** The model selected for a chat is now passed through every
  provider adapter and stage; replies are labelled with the model actually used.
- **Transient provider failures retry automatically** (429/5xx/network/timeout) with backoff
  and `Retry-After`, up to two retries before any output. Thinking/tool parameter failures
  fall back once without those parameters instead of failing the turn.
- **Context is token-budgeted.** History is kept within a configurable estimated-token budget
  (Settings → Mode), older code keeps the newest complete file intact, attachments are only
  resent for the latest turn, and tool results have a total budget.
- **Provider parameters are capability-aware.** `tool_choice` is no longer forced, OpenAI
  reasoning parameters only apply to the official endpoint, native-reasoning effort keys off
  the endpoint URL, and `fetchModels` stores vision/tool/text metadata. Image attachments to
  a known text-only model are blocked with an explanation. Google usage is parsed.
- **MCP reads finish promptly.** SSE responses stop once the matching reply arrives,
  `structuredContent` is surfaced, and tool listing follows up to 50 pages without repeating
  cursors.
- **Tool approvals are argument-aware.** "Always allow" is stored separately from the offered
  tool list (`approvedTools`); sensitive local reads prompt; Live Code writes are validated
  first and approved with a content preview, and runs are validated after reading the file.
- **Install smoke-tests first.** Generated code runs in a sandboxed iframe with stubbed game
  globals and disabled network; a failure asks before installing anyway.
- **Import/export hardening.** Imports are size-capped and sanitised (roles, attachments,
  tool logs; resume checkpoints dropped). Chat export warns that content is included.
  The **Remember keys** toggle is now actually shown in Settings → Data.
- **Stock profile:** UnoRouter stock models are no longer offered — their owner disabled the
  shipped key (401). LiteRouter stock remains the working default. BYOK UnoRouter is unchanged.
- **UI:** streaming re-renders preserve open cards and button focus; attachment removal is a
  real button (historical attachments no longer show a fake delete control); sticker buttons
  and the model select are labelled; the status line is a live region; user messages can be
  edited/deleted (branching), assistants can be regenerated, and chat search matches message
  content, not just titles. Settings → Mode shows estimated context tokens.
- **Harness syntax error fixed** (extra `}` in the truncated-chunk mock) that left the
  browser test hanging on “Starting…”.

### Documentation

- Added `docs/AUDIT.md`: a comparison of AI Mod Maker+ and the original Make a mod against
  real chatbot/agent behaviour.
- Clarified that this project is licensed under **GPL-3.0-only** in the README, NOTICE and
  source header (the full license text and `package.json` already declared it), and corrected
  the NOTICE stock-key wording.

## [1.2.4] — 2026-12-07

### Fixed

- "Improve/fix the mod above" no longer triggers a false relevance rewrite.
- Review and repair can no longer silently replace a working file with a snippet or an
  unrelated mod; replacements must be complete and relevant to the request.
- Syntax is now checked locally when the game's check API is unavailable, so a cut-off file
  cannot be installed in standalone/harness installs.
- Exports labelled "no keys" no longer include secrets hidden in provider/MCP headers.
- localStorage fallback now honours the chat-history limit instead of silently keeping 20.
- Old attachment images are no longer resent on every turn.
- Per-chat save debounce and modal stacking no longer drop pending saves or orphan dialogs.

## [1.2.3] — 2026-12-07

### Fixed

- **Truncated files.** Detect output-limit stops and structurally incomplete files even when
  the code fence is closed. Continue appending the missing tail (up to three rounds) and
  only ship a complete IIFE; warn in the reply if it still looks cut off. Joining the tail
  no longer inserts a newline inside a split string literal.
- **Unrelated output.** A detailed request is compared with the generated code. Generic
  toolkit/logger/ticker boilerplate triggers one rewrite with the request verbatim instead
  of being shipped. If it still does not match, the reply says so.

### Added

- Verified education state fields in the API cheat sheet (`state.school`, `state.hsGrades`,
  `state.collegeGrades`, `state.academics`, `state.scholarship`).
- New installs default to 8192 max tokens (existing settings are unchanged).

## [1.2.2] — 2026-12-07

### Added

- **Live Code tools without a bridge.** When Live Code is installed in the same page,
  AI Mod Maker+ offers `live_code_status`, `live_code_list_files`, `live_code_read_file`,
  `live_code_write_file`, `live_code_run_file` and `live_code_console`. They call Live
  Code's in-page API, so modding works on phones, browsers and installed apps with no
  Node bridge or token. Write and run tools use the existing approval prompt.

## [1.2.1] — 2026-12-07

### Fixed

- **The final `.js` file was often lost after a tool round.** The writer accumulated text
  from every round but returned only the last round's text, so a mod written before a tool
  call disappeared when the model added a short closing message. All round text is now kept.
- **Code extraction now handles real model output.** It prefers a complete IIFE when a reply
  contains several code blocks (a small example followed by the real file), accepts a
  language tag on the same line as the code, and finds a bare IIFE with no fence at all.
- **Unusable replies get one automatic retry** that asks for the complete file only.
- **Truncated files get one continuation request** that supplies the missing tail instead of
  leaving a half-written mod.
- Other fenced snippets are stripped from the prose shown above the file.

## [1.2.0] — 2026-12-06

### Changed

- **Workshop stock now mirrors the game's two routers.** The game added LiteRouter next to
  UnoRouter: 36 LiteRouter ids (prefixed `l:`) and the same 15 UnoRouter ids. The stock
  profile lists both, LiteRouter first, and defaults to `l:deepseek-v4.1-flash:free`.
- Stock ids starting with `l:` are sent to `https://api.literouter.com/v1` with the
  LiteRouter key, and the prefix is stripped before the request. Other ids keep using
  `https://api.unorouter.com/v1` with the UnoRouter key.
- Added a **LiteRouter** BYOK preset.
- The model picker and the stock model browser are grouped by router.

### Fixed

- **The Workshop stock keys are read again.** The game now scrambles `AI_KEY` and `AI_KEY_L`
  with its own LCG/XOR routine, so the old plain-string reader found nothing and every
  stock request failed. Both keys are decoded in memory with the same routine.
- A decode that does not look like a key is treated as "not found" instead of being sent as
  an authorization header.
- Settings shows which of the two stock keys were found; **Refresh stock keys** re-reads
  both.

## [1.1.2] — 2026-12-06

### Fixed

- Restored `deepseek-v4.1-flash:free` to the Workshop stock list. It is not currently listed
  by UnoRouter's public catalog, but it is kept because it is one of the game's stock ids.
  Pick another stock model if that one fails.
- The 1.1.1 release asset accidentally omitted that id; this release is the corrected one.

## [1.1.1] — 2026-12-06

### Changed

- **No non-stock model ids are hardcoded.** Every BYOK preset now starts with an empty
  model field and an empty model list. Use **Fetch models** or type the id returned by the
  provider. Only the Workshop stock profile keeps its explicit 15-model list, because that
  list belongs to the game.
- Added a **Select a model…** placeholder and a Settings prompt when a profile has a key but
  no model yet.
- Removed the model-name check for Gemini native thinking; the setting is now applied
  whenever native reasoning is enabled, and can be turned off if a model rejects it.

## [1.1.0] — 2026-12-06

### Added

- **Resume where it left off.** The plan, tool rounds, extracted code, review and repair
  stage are checkpointed to the chat. If the stream drops, the page reloads, or you press
  Stop, a **Continue** banner resumes from the last completed stage instead of redoing the
  whole request.
- **Discard** on the banner to throw the checkpoint away.
- Resume checkpoints are stored in IndexedDB with the chat and survive a game reload.

### Changed

- Starting a normal new message clears an old checkpoint, so a new request is never mixed
  with an interrupted one.
- Completed write state (history messages, raw stream) is removed from the checkpoint once
  the file is extracted, keeping saves small.

## [1.0.2] — 2026-12-06

Bug-fix release for Gemini tool calls. No breaking changes.

### Fixed

- **Gemini 3 tool calls failed with** `Function call is missing a thought_signature in
  functionCall parts`. The signature returned with a `functionCall` part is now captured and
  echoed back in the assistant history for the tool result, as Gemini requires.
- The real-condition mock now rejects function-call parts that omit the signature, so this
  regression is covered by the test setup.

## [1.0.1] — 2026-12-06

Bug-fix release. No breaking changes; reinstall `dist/ai-mod-maker-plus.js` to pick it up.

### Fixed

- **Gemini requests failed with HTTP 400** (`Unknown name "content" at contents[d]`).
  Google `contents[]` now uses `parts[]` instead of `content[]`.
- **Composer lost focus and the draft while the AI streamed.** It was being rebuilt on every
  streaming tick. It now remounts only when its state changes and restores focus/selection.
- **Scroll jumped to the bottom while reading an older message.** The chat now follows the
  stream only when you are already near the bottom.
- **Model picker sent you back to Settings** when changing provider. It stays in the picker.
- **Syntax errors and high-severity static findings did not always trigger repair.**
  They now force the repair stage even when the reviewer says `pass`.
- **Unchecking every MCP tool allowed all tools again.** The last uncheck now blocks that
  server's tools.
- **Delayed chat saves could target the wrong conversation.** The save now captures its
  target chat.
- **The browser harness could hang** when several tabs were open, because of
  `indexedDB.deleteDatabase`. It now clears the stores instead.

### Added

- **Browse models** button in provider settings. It opens the model picker, which was
  previously unreachable from the UI.
- `gpt-image-*` to the image-generator filter. Vision / image-to-text models are untouched.

### Changed

- MCP tool checkbox hint now explains that checked tools are allowed and unchecking all
  blocks the server.

## [1.0.0] — 2026-12-06

First public release.

### Added

- Standalone add-on for the Workshop's existing **Make a mod** row. No game source edits and
  no new menu row.
- Stock Instagram-style chat layout: bubbles, avatar, timestamps, model picker, seven
  themes, wallpapers, and the emoji / file / photo / sticker composer.
- All 15 original model ids, kept in a separate **Workshop stock** group.
- BYOK providers: UnoRouter, OpenRouter, OpenAI, Anthropic, Google Gemini, Groq, DeepSeek,
  Mistral, Ollama, LM Studio, and custom OpenAI-compatible endpoints.
- Unlimited provider profiles, each with its own name, key, base URL, model and headers.
- Read-only **Workshop stock** profile. Reads the Workshop's shipped key at runtime, hides
  it in the UI, and never writes it to storage, exports or this repository.
- Custom system prompt with Balanced / Strict / UI-first / Minimal / Blank presets, saved
  presets, and `{{API}}`, `{{PLAN}}`, `{{TOOLS}}`, `{{DATE}}` variables.
- **Fast**, **Plan** and **Deep** reasoning modes. Deep runs plan → write → static check →
  review → repair. Plans, reviews, thinking and tool calls render as collapsible cards.
- MCP Streamable HTTP client: `initialize`, `tools/list` pagination, `tools/call`, SSE
  responses, `Mcp-Session-Id`, approval prompts, tool logs and per-server tool allow-lists.
- Built-in local tools: game API lookup, static validation, installed mod list and saved
  mod code reader.
- Streaming replies with a Stop button.
- Multiple chats in IndexedDB, auto-titles, search, export/import, and one-time import of
  the stock maker's old conversation.
- Install, copy, download and "Improve" actions; static validation before install;
  before/after diff after a repair.
- Chat-only model lists: image generators filtered, vision models kept.
- Themed thin scrollbars that follow the active stock palette.
- Browser harness, Node unit tests, optional real-game test server and CI.

### Notes

- Keys are stored in IndexedDB and are not encrypted. Use a key with a spending limit that
  you can revoke.
- The Workshop stock key is read from the game at runtime. It is not included in this
  repository.
- Generated mods are not sandboxed. Read the code before installing.

[Unreleased]: https://github.com/Mdika131/NaBlooLife-AI-Mod-Maker-Plus/compare/v1.3.1...HEAD
[1.3.1]: https://github.com/Mdika131/NaBlooLife-AI-Mod-Maker-Plus/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/Mdika131/NaBlooLife-AI-Mod-Maker-Plus/compare/v1.2.5...v1.3.0
[1.2.5]: https://github.com/Mdika131/NaBlooLife-AI-Mod-Maker-Plus/compare/v1.2.4...v1.2.5
[1.2.4]: https://github.com/Mdika131/NaBlooLife-AI-Mod-Maker-Plus/compare/v1.2.3...v1.2.4
[1.2.3]: https://github.com/Mdika131/NaBlooLife-AI-Mod-Maker-Plus/compare/v1.2.2...v1.2.3
[1.2.2]: https://github.com/Mdika131/NaBlooLife-AI-Mod-Maker-Plus/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/Mdika131/NaBlooLife-AI-Mod-Maker-Plus/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/Mdika131/NaBlooLife-AI-Mod-Maker-Plus/compare/v1.1.2...v1.2.0
[1.1.2]: https://github.com/Mdika131/NaBlooLife-AI-Mod-Maker-Plus/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/Mdika131/NaBlooLife-AI-Mod-Maker-Plus/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/Mdika131/NaBlooLife-AI-Mod-Maker-Plus/compare/v1.0.2...v1.1.0
[1.0.2]: https://github.com/Mdika131/NaBlooLife-AI-Mod-Maker-Plus/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/Mdika131/NaBlooLife-AI-Mod-Maker-Plus/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/Mdika131/NaBlooLife-AI-Mod-Maker-Plus/releases/tag/v1.0.0
