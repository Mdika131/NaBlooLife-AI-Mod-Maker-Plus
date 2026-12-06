// Minimal Streamable-HTTP MCP server for local testing.
// No dependencies: node examples/mcp-server.mjs
// Then add http://localhost:8787/mcp as an MCP server in AI Mod Maker+.
import http from "node:http";

const PORT = Number(process.env.PORT || 8787);
const ORIGIN = process.env.ALLOW_ORIGIN || "*";

const headers = () => ({
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "content-type, authorization, mcp-session-id, mcp-protocol-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Expose-Headers": "mcp-session-id",
  "Content-Type": "application/json",
});

const TOOLS = [
  {
    name: "game_api",
    description: "Return verified NaBlooLife API notes for a query.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", description: "state, say, jCard, yearly …" } },
    },
  },
  {
    name: "echo",
    description: "Echo a short message. Useful for testing tool calls.",
    inputSchema: { type: "object", properties: { text: { type: "string" } } },
  },
];

const NOTES = {
  state: "state.age, state.money, state.cash, state.stats.Happiness/Health/Smarts/Looks (0..100), state.family, state.cars.",
  say: "say(text) appends one line to the life log.",
  jcard: "jCard({tag,title,lead,rows,choices,close}) shows a card with buttons.",
  yearly: "Hook ageBtn with addEventListener('click', () => setTimeout(yearly, 120)); retry with setTimeout(hook, 200).",
};

http
  .createServer((req, res) => {
    if (req.method === "OPTIONS") {
      res.writeHead(204, headers());
      return res.end();
    }
    if (req.method !== "POST") {
      res.writeHead(405, headers());
      return res.end(JSON.stringify({ error: "POST only" }));
    }
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      let msg;
      try {
        msg = JSON.parse(raw || "{}");
      } catch {
        res.writeHead(400, headers());
        return res.end(JSON.stringify({ error: "bad JSON" }));
      }
      const reply = (result, status = 200) => {
        res.writeHead(status, { ...headers(), "Mcp-Session-Id": "local-session" });
        res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id ?? null, result }));
      };
      if (msg.method === "initialize") {
        return reply({ protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "example-mcp", version: "1.0.0" } });
      }
      if (msg.method === "notifications/initialized") {
        res.writeHead(202, headers());
        return res.end();
      }
      if (msg.method === "tools/list") {
        return reply({ tools: TOOLS, nextCursor: undefined });
      }
      if (msg.method === "tools/call") {
        const { name, arguments: args = {} } = msg.params || {};
        let text = "Unknown tool.";
        if (name === "echo") text = String(args.text || "");
        if (name === "game_api") text = NOTES[String(args.query || "").toLowerCase()] || "No note for that query. Try state, say, jCard or yearly.";
        return reply({ content: [{ type: "text", text }], isError: false });
      }
      res.writeHead(400, headers());
      res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id ?? null, error: { code: -32601, message: "Method not found" } }));
    });
  })
  .listen(PORT, () => console.log("Example MCP server on http://localhost:" + PORT + "/mcp"));
