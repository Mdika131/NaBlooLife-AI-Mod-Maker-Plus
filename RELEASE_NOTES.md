# Release notes — AI Mod Maker+ v1.0.2

Ready-to-paste text for GitHub Releases and the Workshop update field.

---

## GitHub release

### AI Mod Maker+ v1.0.2

Bug-fix release. No breaking changes. Reinstall `dist/ai-mod-maker-plus.js` after updating.

**Highlights**

- **Gemini 3 tool calls work now.** Gemini returns a `thoughtSignature` value with each
  function-call part and requires it back when the tool result is sent. The add-on now keeps
  that signature through the tool loop instead of dropping it.
- **Gemini requests are correct.** Google `contents[]` uses `parts[]` (the earlier
  `Unknown name "content"` 400 is fixed).
- **The composer no longer resets while the AI writes.** Focus and the draft survive the
  stream.
- **Reading older messages no longer yanks you to the bottom.** The chat follows the stream
  only when you are near the bottom.
- **Syntax errors and high-severity findings now trigger repair**, even if the reviewer says
  `pass`.
- **Unchecking every MCP tool now blocks that server** instead of allowing all.
- Added a **Browse models** button and filtered `gpt-image-*` models.

**Install**

1. Game → **Settings → Custom Mod Sources → Pick a .js file**
2. Pick `dist/ai-mod-maker-plus.js`
3. Turn the source on
4. Open **Workshop → Make a mod**

**Upgrade note**

Custom Mod Sources stores its own copy of the file. Re-pick `dist/ai-mod-maker-plus.js`
after updating; replacing the file on disk alone does not update an installed source.

**Compatibility**

Built against the current NaBlooLife Overhaul Workshop (`scripts/tools/workshop.js?v=18`).
It hooks the existing `[data-w="ai"]` row; no game files are modified.

**License**

MIT for this add-on. NaBlooLife and its Workshop belong to their respective authors. This
is an unofficial add-on.

---

## Workshop / listing update

**v1.0.2 — Gemini tool-call fix**

- Fixed Gemini 3 tool calls by preserving the required `thoughtSignature`.
- Fixed Gemini `contents[].parts[]` payloads.
- Composer keeps focus and drafts while the AI streams.
- Chat scroll stays where you are reading.
- Syntax errors now trigger repair.
- Added Browse models.
- Unchecking all MCP tools now blocks the server.
- Filtered image-generation models.

Reinstall the `.js` after updating.
