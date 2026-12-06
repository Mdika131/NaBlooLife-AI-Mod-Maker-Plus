# Release notes — AI Mod Maker+ v1.1.0

Ready-to-paste text for GitHub Releases and the Workshop update field.

---

## GitHub release

### AI Mod Maker+ v1.1.0

This release adds **resume**, plus the Gemini tool-call fixes from 1.0.2.

**Resume where it left off**

A long mod generation can stop for many reasons: a dropped connection, a provider timeout, a
reload, or pressing Stop. The add-on now checkpoints the plan, tool results, extracted code,
review and repair stage.

- A **Continue** banner appears with the saved stage and time.
- Continue retries only the unfinished step. The plan and tool results are kept.
- **Discard** throws the checkpoint away.
- Checkpoints are stored in IndexedDB with the chat, so they survive a full game reload.
- Sending a new message clears an old checkpoint, so requests never mix.

**Gemini**

- Gemini 3 tool calls now work: the required `thoughtSignature` is kept through the tool loop
  and echoed back with the function-call part.
- Gemini requests use `contents[].parts[]` (the earlier `Unknown name "content"` 400 is fixed).

**Also in this build**

- Composer keeps focus and drafts while the AI streams.
- Chat scroll stays where you are reading.
- Syntax errors and high-severity findings trigger repair.
- Unchecking every MCP tool blocks that server.
- Browse models button; image-generator models filtered.
- Themed scrollbars and the stock layout, themes and wallpapers.

**Install**

1. Game → **Settings → Custom Mod Sources → Pick a .js file**
2. Pick `ai-mod-maker-plus.js` from the release assets
3. Turn the source on
4. Open **Workshop → Make a mod**

**Upgrade note**

Custom Mod Sources stores its own copy. Re-pick the release file; replacing it on disk alone
does not update an installed source.

**Compatibility**

Built against the current NaBlooLife Overhaul Workshop (`scripts/tools/workshop.js?v=18`).
Hooks the existing `[data-w="ai"]` row; no game files are modified.

**License**

MIT for this add-on. NaBlooLife and its Workshop belong to their respective authors.
Unofficial add-on.

---

## Workshop / listing update

**v1.1.0 — resume + Gemini fixes**

- Added **Continue** after a stop, timeout or reload. Saves the plan, tool results and code.
- Fixed Gemini 3 tool calls by preserving `thoughtSignature`.
- Fixed Gemini `contents[].parts[]` payloads.
- Composer keeps focus and drafts while streaming.
- Chat scroll stays where you are reading.
- Syntax errors trigger repair.
- Unchecking all MCP tools blocks the server.
- Added Browse models; filtered image-generation models.

Reinstall the `.js` after updating.
