# Notice

This is an **unofficial, standalone add-on**. It does not modify, bundle or redistribute
NaBlooLife Overhaul or its Workshop source.

- Original game / Workshop: https://github.com/LordCrazyerOfLife/NaBlooLife-Overhaul
- The Workshop's "Make a mod" feature is implemented in `scripts/tools/workshop.js`.
- Files under `vendor/` here are local read-only reference copies for development and are
  **excluded from git** by `.gitignore`. Do not publish them.

The add-on hooks the existing Workshop row in the running page and uses the game's
public globals (`FL_WORKSHOP`, `FL_MODS_USER`, `MOD_SWITCH`, `sList`, `screen`). It adds
no menu row of its own. Generated code is installed through the game's own
`FL_MODS_USER.add()`.

The Workshop's shipped API key is not reused or copied into this project. Bring your own
key in Settings.

The GNU GPL v3.0 license in `LICENSE` applies only to the new code in this repository.
