# MCP servers

AI Mod Maker+ speaks **Streamable HTTP** (MCP spec 2025-03-26 / 2024-11-05). The game is
a browser, so a server must allow cross-origin requests from the game's origin.

## Add a server

Settings → Tools → Add MCP server:

- **Name** — anything you like
- **URL** — the full HTTP(S) endpoint, e.g. `https://tools.example.com/mcp`
- **Bearer token** — optional, sent as `Authorization: Bearer …`
- **Extra headers** — optional JSON object
- **Auto-approve** — skip the permission prompt for this server

Press **Test & load tools**. On success the tools appear with checkboxes; unchecked
means "allow all". Press Save.

## What the client does

POSTs JSON-RPC 2.0 with:

```
Content-Type: application/json
Accept: application/json, text/event-stream
Authorization: Bearer …          (if a token was set)
Mcp-Session-Id: …                (after initialize, if the server sent one)
MCP-Protocol-Version: …          (after initialize)
```

Methods used: `initialize`, `notifications/initialized`, `tools/list` (paginated via
`nextCursor`), and `tools/call`. Responses may be plain JSON or an SSE stream; both are
supported. A `202` with no body is treated as an acknowledgement.

Tool results are flattened to text for the model. Images are shown as a placeholder.

## Tool naming

A tool from server `srv` named `game_api` becomes `mcp__srv__game_api`. Names are
sanitized to `[A-Za-z0-9_-]` and truncated to 64 characters. The model only ever sees
the safe name; the mod maps it back before calling `tools/call`.

## CORS checklist

```
Access-Control-Allow-Origin: https://your-game-origin.example
Access-Control-Allow-Headers: content-type, authorization, mcp-session-id, mcp-protocol-version
Access-Control-Allow-Methods: POST, OPTIONS
Access-Control-Expose-Headers: mcp-session-id
```

Handle `OPTIONS` with `204`. Without these headers the browser will show
"Could not reach MCP server … (CORS)" even if the server works from curl.

If the game is served over HTTPS, a plain `http://localhost` MCP server is mixed
content and will be blocked. Put the server behind HTTPS or a tunnel.

## Example

`examples/mcp-server.mjs` is a small dependency-free Node server with one `game_api`
tool. Run `node examples/mcp-server.mjs`, then add `http://localhost:8787/mcp` in
Settings if the game itself is on localhost.

## Built-in tools

Even with no MCP server, these are available when Tools → built-in is on:

- `game_api({query})` — verified globals and hook patterns
- `validate_mod({code})` — static checks, no execution
- `list_installed_mods()` — names/ids/sizes of local mods
- `read_installed_mod({id})` — saved code of one local mod (truncated)
