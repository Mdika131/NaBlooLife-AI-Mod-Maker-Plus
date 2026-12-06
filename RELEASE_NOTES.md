# Release notes — AI Mod Maker+ v1.1.2

Ready-to-paste text for GitHub Releases and the Workshop update field.

---

## GitHub release

### AI Mod Maker+ v1.1.2

Model lists are no longer hardcoded, plus resume and the Gemini fixes.

**Models**

- **No non-stock model ids are bundled.** Every BYOK preset starts empty. Add a key, press
  **Fetch models**, and pick one — or type the id your provider documents.
- The **Workshop stock** profile keeps the game's 15 ids, including
  `deepseek-v4.1-flash:free`. UnoRouter's public catalog does not currently list that one;
  pick another stock model if it fails.
- A **Select a model…** placeholder and a Settings prompt appear when a profile has a key
  but no model yet.
- Native Gemini thinking is no longer gated on a model-name check; it is applied when the
  **Native reasoning** setting is on and can be turned off if a model rejects it.

**Resume**

- A long generation can stop from a dropped connection, timeout, reload or Stop.
- The plan, tool results, extracted code, review and repair stage are checkpointed.
- A **Continue** banner resumes only the unfinished step; **Discard** throws it away.
- Checkpoints live in IndexedDB with the chat and survive a full reload.
- Sending a new message clears an old checkpoint.

**Gemini**

- Gemini 3 tool calls preserve the required `thoughtSignature`.
- Gemini requests use `contents[].parts[]` (the earlier `Unknown name "content"` 400 is fixed).

**Also in this build**

- Composer keeps focus and drafts while streaming.
- Chat scroll stays where you are reading.
- Syntax errors and high-severity findings trigger repair.
- Unchecking every MCP tool blocks that server.
- Browse models button; image-generator models filtered.
- Themed scrollbars, stock layout, themes and wallpapers.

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

**v1.1.2 — model lists + resume**

- Removed all hardcoded non-stock model ids. Use Fetch models or type an id.
- Workshop stock profile keeps the game's 15 models, including the old DeepSeek id.
- Added **Continue** after a stop, timeout or reload.
- Fixed Gemini 3 `thoughtSignature` tool calls.
- Fixed Gemini `contents[].parts[]` payloads.
- Composer keeps focus and drafts while streaming.
- Chat scroll stays where you are reading.
- Syntax errors trigger repair.
- Unchecking all MCP tools blocks the server.
- Added Browse models; filtered image-generation models.

Reinstall the `.js` after updating.
