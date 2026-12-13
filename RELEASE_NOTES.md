# Release notes — AI Mod Maker+ v1.3.0

Ready-to-paste text for GitHub Releases and the Workshop update field.

---

## GitHub release

### AI Mod Maker+ v1.3.0 — standalone

The game disabled its own maker, so this mod becomes fully standalone. Breaking change for
stock-profile users: **BYOK only** now.

**Standalone entry**

- Own **AI Mod Maker+** row in the Main Menu (Custom Mods section). No Workshop maker needed.
- Proper on/off lifecycle: toggling the source in Settings removes/restores it without reload.
- Legacy Workshop-row hook kept as a fallback if the game re-adds that row.

**BYOK only**

- The Workshop stock profile, bundled stock model ids, and runtime key decoding are removed.
- Add your own key (LiteRouter/UnoRouter/OpenRouter/OpenAI/Anthropic/Gemini/Groq/DeepSeek/
  Mistral/Ollama/LM Studio/custom), press **Fetch models**, pick a model.
- Old stock chats are remapped to your active BYOK profile; saved stock profiles are dropped.

**Agent reliability**

- Per-chat model honoured everywhere; replies labelled with the model actually used.
- Transient failures retry with backoff/`Retry-After`; unsupported thinking/tool params fall back once.
- Token-budgeted context with compaction summary; newest complete file kept intact.
- Planner/reviewer JSON retries once with an explicit correction when unparseable.
- Tool arguments validated against their schemas before execution, with corrective errors.
- Capability-aware providers (vision/tools metadata), Google usage parsed, no forced `tool_choice`.

**Safety**

- Tool approvals bind to the exact tool; sensitive reads prompt; Live Code writes/runs are
  validated with content-aware approval.
- Installs smoke-test in a sandboxed iframe (network disabled) before injecting.
- Imports sanitised/capped; export warns; Remember-keys toggle exposed.

**UI**

- Cards/focus survive streaming; labelled controls and live status; edit/delete/regenerate
  messages; rename chats; content search; diagnostics copy on errors.

**Install**

1. Game → **Settings → Custom Mod Sources → Pick a .js file**
2. Pick `ai-mod-maker-plus.js` from the release assets
3. Turn the source on
4. Open **Main Menu → AI Mod Maker+**

Re-pick the file after updating (Custom Mod Sources keeps its own copy).

**Compatibility:** current NaBlooLife Overhaul (`workshop.js?v=19`, mod loader). No game files
modified.

**License:** GPL-3.0-only for this add-on. Unofficial; NaBlooLife belongs to its authors.

---

## Workshop / listing update

**v1.3.0 — standalone, BYOK only**

- Own Main Menu entry. Works without the game's disabled maker.
- Removed stock profile/keys/models — bring your own key and fetch models.
- Resume checkpoints, retries, token-budgeted context, tool validation.
- Safer tool approvals and sandboxed install smoke test.
- Editing/regenerating messages, chat rename/search, diagnostics copy.

Reinstall the `.js` after updating.
