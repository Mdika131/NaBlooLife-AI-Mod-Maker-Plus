# Security

## Reporting

Open a private security advisory on GitHub, or contact the maintainer directly. Do not open
a public issue for a key leak or a path that lets generated code run during validation.

## Keys

- The add-on does not ship an API key. The **Workshop stock** profile reads the key from the
  game's already-loaded `scripts/tools/workshop.js` at runtime; it is never written to
  IndexedDB, exports, logs or this repository.
- User keys and MCP tokens live in IndexedDB in the game's origin. They are not encrypted.
  Any script running on that page can read them. Use keys with a spending limit that you can
  revoke.
- Exports strip keys and tokens by default. The Workshop stock key is always stripped.
- Requests go only to the provider URL in Settings, with the headers shown there.

## Mod installation

Generated mods are not sandboxed. They run with the same access as the game. The Install
button performs static checks (`eval`, `new Function`, `document.write`, external scripts,
network calls, missing guards, unclamped stats) but those checks are not a guarantee. Read
the code before installing.

## MCP

MCP servers are third-party services. A tool call can read or change anything the server
allows. Calls prompt before running unless you enable auto-approve. The browser can only
reach servers that allow CORS from the game's origin.

## Test data

Test servers in `test/` stream game files from `GAME_ROOT` and never copy them. They refuse
paths inside this repo, a worktree, an `.opencode` folder, temp, or `C:`. Never commit a game
clone, API keys, request logs, or IndexedDB dumps.
