# Release notes — AI Mod Maker+ v1.2.0

Ready-to-paste text for GitHub Releases and the Workshop update field.

---

## GitHub release

### AI Mod Maker+ v1.2.0

LiteRouter support, and the Workshop stock keys work again.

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

MIT for this add-on. NaBlooLife and its Workshop belong to their respective authors.
Unofficial add-on.

---

## Workshop / listing update

**v1.2.0 — LiteRouter + scrambled stock keys**

- Workshop stock now mirrors the game's two routers: 36 LiteRouter ids (default) + 15
  UnoRouter ids.
- Stock defaults to `l:deepseek-v4.1-flash:free`.
- Both scrambled stock keys are decoded at runtime, in memory.
- Added a LiteRouter BYOK preset.
- Model picker grouped by router.
- Fixed: the old plain-string key reader found nothing after the game's update.

Reinstall the `.js` after updating.
