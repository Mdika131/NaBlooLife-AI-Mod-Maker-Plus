# Release notes — AI Mod Maker+ v1.2.5

Ready-to-paste text for GitHub Releases and the Workshop update field.

---

## GitHub release

### AI Mod Maker+ v1.2.5

Audit follow-up: the remaining chatbot/agent issues are fixed.

- **Model selection is honoured per chat.** The chosen model is passed through every provider
  adapter and stage, and replies are labelled with the model actually used.
- **Transient failures retry automatically** with backoff and `Retry-After` (429/5xx/network),
  before any output is streamed. Unsupported thinking/tool parameters fall back once instead
  of failing the turn.
- **Context is token-budgeted** (Settings → Mode shows the estimate). The newest complete
  file is kept intact, older code is trimmed, images are only resent for the latest turn, and
  tool results have a total budget.
- **Capability-aware providers.** Model metadata (vision/tools/text) is stored from
  `/models`; image attachments to a known text-only model are blocked clearly. No forced
  `tool_choice`, OpenAI reasoning parameters only on the official endpoint, Google usage parsed.
- **MCP:** SSE reads stop at the matching response, `structuredContent` is surfaced, tool
  listing follows up to 50 pages.
- **Safer tools.** “Always allow” is separate from the offered-tool list. Sensitive reads
  prompt. Live Code writes are validated and approved with a content preview; runs are
  validated after reading the file.
- **Install smoke test.** Code runs first in a sandboxed iframe with stubbed game globals and
  network disabled; failures ask before installing anyway.
- **Import/export hardening.** Imports are size-capped and sanitised; chat export warns what
  it contains; the Remember-keys toggle is now in Settings → Data.
- **Stock:** UnoRouter stock models are no longer offered — their owner disabled the shipped
  key. LiteRouter stock remains the working default. BYOK UnoRouter is unchanged.
- **UI:** open cards and focus survive streaming; real labelled buttons; edit/delete/regenerate
  messages; chat search covers message content.
- Fixed a syntax error in the browser test harness.

**Install:** Settings → Custom Mod Sources → pick the release `ai-mod-maker-plus.js`, enable it,
open Workshop → Make a mod. Re-pick the file after updating.

**License:** GPL-3.0-only for this add-on. Unofficial; NaBlooLife belongs to its authors.

**Also in v1.2.3**

Better final files: incomplete output is finished automatically, and unrelated boilerplate
is rejected and rewritten.

**File quality**

- Detects a file cut off by the output limit even when the model closed the code fence, then
  asks for the missing tail until the file is structurally complete (up to three rounds).
- Picks the complete file when a reply has several code blocks, not just the longest one.
- New installs default to 8192 max tokens instead of 4096. Existing settings are unchanged.
- If the file still looks cut off, the reply says so instead of failing silently.

**Request relevance**

- A detailed request is checked against the generated code. Generic "QoL Toolkit"-style
  boilerplate is no longer shipped: one rewrite asks for the features actually requested.
- The prompt now forbids toolkits, loggers, tickers and placeholders, and adds verified
  education state fields (`state.school`, `state.hsGrades`, `state.academics`) so school and
  college mods are grounded in the real game.
- If the file still does not match the request after the rewrite, the reply warns you.

**Also in v1.2.2**

Works with Live Code on any device. Install **Live Code** and **AI Mod Maker+** as Custom
Mod Sources; no bridge, Node server or token is needed.

**Live Code tools**

- New built-in tools: `live_code_status`, `live_code_list_files`, `live_code_read_file`,
  `live_code_write_file`, `live_code_run_file` and `live_code_console`.
- They use Live Code's in-page API and its on-device files, so a phone browser or installed
  app can create, edit, run and debug mods with an AI agent.
- Write and run tools still ask for approval through the normal tool prompt.
- When Live Code is not installed, the tools explain what to install instead of failing.

**Also in v1.2.1**

Fixes the missing final `.js` file. This predates the LiteRouter update.

**Final file**

- A mod written in an earlier tool round is no longer thrown away when a later round
  returns only a short closing message. This was the most common cause.
- If a reply contains several code blocks, the complete IIFE is used instead of the first
  snippet.
- Code is also recognised when the language tag shares a line with the code, when there is
  no fence at all, and when the file was cut off by the output limit (one continuation
  request completes it).
- A reply with no usable file gets one automatic retry asking for the complete file only.

**Also in v1.2.0**

**Workshop stock**

- The game's Make a mod now uses **two routers**: LiteRouter (36 ids, prefixed `l:`) and
  UnoRouter (15 ids). The stock profile lists both, LiteRouter first.
- **LiteRouter is the default**, starting on `l:deepseek-v4.1-flash:free`.
- Ids starting with `l:` go to `https://api.literouter.com/v1` with the LiteRouter key and
  the prefix is stripped. The other ids still go to `https://api.unorouter.com/v1`.
- The game now scrambles both keys with its own `_d()` routine. The add-on decodes them the
  same way, in memory only — nothing is written to storage or exports.
- The settings panel shows which keys were found; **Refresh stock keys** re-reads them.

**Also**

- New **LiteRouter** BYOK preset (your own key, separate from the stock profile).
- The model picker is grouped by router, with the `l:` prefix visible on stock ids.
- A failed key decode now reports "not found" instead of sending garbage as a key.

**Install**

1. Game → **Settings → Custom Mod Sources → Pick a .js file**
2. Pick `ai-mod-maker-plus.js` from the release assets
3. Turn the source on
4. Open **Workshop → Make a mod**

**Upgrade note**

Custom Mod Sources stores its own copy. Re-pick the release file; replacing it on disk alone
does not update an installed source.

**Compatibility**

Built against the current NaBlooLife Overhaul Workshop (`scripts/tools/workshop.js?v=19`,
commit `4d2184d`). Hooks the existing `[data-w="ai"]` row; no game files are modified.

**License**

GNU GPL v3.0 for this add-on. NaBlooLife and its Workshop belong to their respective
authors. Unofficial add-on.

---

## Workshop / listing update

**v1.2.1 — final file fixes**

- Fixed: a mod written before a tool call was lost when the model added a closing message.
- Fixed: the first of several code blocks was used instead of the complete file.
- Handles same-line language tags, bare IIFEs and output-truncated files.
- One automatic retry when a reply has no usable file.

**v1.2.0 — LiteRouter + scrambled stock keys**

- Workshop stock now mirrors the game's two routers: 36 LiteRouter ids (default) + 15
  UnoRouter ids.
- Stock defaults to `l:deepseek-v4.1-flash:free`.
- Both scrambled stock keys are decoded at runtime, in memory.
- Added a LiteRouter BYOK preset.
- Model picker grouped by router.
- Fixed: the old plain-string key reader found nothing after the game's update.

Reinstall the `.js` after updating.
