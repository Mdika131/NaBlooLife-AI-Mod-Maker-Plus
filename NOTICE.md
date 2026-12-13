# Notice

This is an **unofficial, standalone add-on**. It does not modify, bundle or redistribute
NaBlooLife Overhaul or its Workshop source.

- Original game / Workshop: https://github.com/LordCrazyerOfLife/NaBlooLife-Overhaul
- The Workshop's "Make a mod" feature is implemented in `scripts/tools/workshop.js`.
- Files under `vendor/` here are local read-only reference copies for development and are
  **excluded from git** by `.gitignore`. Do not publish them.

The add-on adds its own **AI Mod Maker+** row to the Main Menu Custom Mods section
(via `MOD_SWITCH.menuRow`) and uses the game's public globals (`FL_MODS_USER`, `MOD_SWITCH`,
`sList`, `screen`). If the Workshop ever re-adds its Make a mod row, a capture listener
also routes that row here. Generated code is installed through the game's own
`FL_MODS_USER.add()`.

This mod is **BYOK-only**: no API key is bundled, copied, or read from the game. The game's
maker row is now disabled/hidden upstream and its UnoRouter stock key no longer works, so
there is no stock profile to depend on. Profiles use the player's own keys.

The GNU GPL v3.0-only license in `LICENSE` applies only to the new code in this repository.
