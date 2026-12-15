# Release notes — AI Mod Maker+ v1.3.1

Ready-to-paste text for GitHub Releases and the Workshop update field.

---

## GitHub release

### AI Mod Maker+ v1.3.1 — generation reliability fixes

**Fixed**

- Final streaming chunk no longer lost when an SSE response ends without a trailing blank
  line (replies could arrive empty or cut off).
- Unsupported provider parameters no longer kill the turn: stream-unsupported endpoints retry
  non-streaming, temperature/thinking rejections retry once without them, and
  `max_tokens`/context-too-large errors retry with a halved output budget.
- Context budget adapts to the model's reported context size, so small free models are no
  longer overflowed by default history.
- First-run setup: sending with no key/model now opens Settings → Provider with an explanation
  and keeps your draft, instead of posting and erroring.

**Still in this build (1.3.0)**

- Standalone Main Menu entry (`AI Mod Maker+`), proper on/off lifecycle.
- BYOK only — no bundled keys or model ids. Fetch models after adding your key.
- Resume checkpoints, Plan/Deep review+repair, tool validation, sandbox install smoke test.

**Install:** Settings → Custom Mod Sources → pick `ai-mod-maker-plus.js` → enable →
Main Menu → AI Mod Maker+. Re-pick the file after updating.

**License:** GPL-3.0-only. Unofficial; NaBlooLife belongs to its authors.

---

## Workshop / listing update

**v1.3.1 — generation fixes**

- Fixed lost final streaming chunk (empty/cut-off replies).
- Auto-fallback for unsupported stream/temperature/thinking params and oversized requests.
- Context budget adapts to small models.
- Clear first-run guidance instead of a failed send.

Reinstall the `.js` after updating.
