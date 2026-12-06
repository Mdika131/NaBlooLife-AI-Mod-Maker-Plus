// Local server for real-condition testing: serves the real NaBlooLife Overhaul game
// and exposes controlled OpenAI-compatible / Anthropic / Gemini / MCP endpoints.
// node test/real-server.mjs
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(HERE, "..");
const ROOT = path.resolve(process.env.GAME_ROOT || path.resolve(PROJECT_ROOT, "..", "NaBlooLife-Overhaul"));

/* The game is served straight from its one clone. Nothing here copies it.
 * Refuse the test if GAME_ROOT points at a repo, worktree, .opencode folder,
 * temp directory or C:, so an accidental copy can never be used or encouraged. */
function assertInPlace(root) {
  const bad = [];
  if (/^c:[\\/]/i.test(root)) bad.push("the C: drive");
  if (root === PROJECT_ROOT || root.startsWith(PROJECT_ROOT + path.sep)) bad.push("this add-on repository");
  if (/[\\/](\.opencode|worktrees?|_real-test|NaBlooLife-AI-Mod-Maker)([\\/]|$)/i.test(root)) bad.push("a repo/worktree/.opencode folder");
  if (root === path.resolve(os.tmpdir()) || root.startsWith(path.resolve(os.tmpdir()) + path.sep)) bad.push("a temp folder");
  if (/(^|[\\/])NaBlooLife-AI-Mod-Maker([\\/]|$)/i.test(root)) bad.push("this add-on repository");
  if (bad.length) {
    console.error(
      "Refusing to serve the game from " + root + " (" + [...new Set(bad)].join(", ") + ").\n" +
        "Keep one clone outside this repo (for example a sibling NaBlooLife-Overhaul folder)\n" +
        "and serve it in place. Never copy it into this repo, a worktree, an .opencode folder,\n" +
        "temp, or C:. Set GAME_ROOT if it lives elsewhere.",
    );
    process.exit(1);
  }
  if (!fs.existsSync(path.join(root, "game.html"))) {
    console.error("No game.html in " + root + ". Clone the game once outside this repo and set GAME_ROOT (see AGENTS.md).");
    process.exit(1);
  }
}
assertInPlace(ROOT);

const PORT = Number(process.env.PORT || 8899);
const log = [];
const record = (req, url, body) => {
  log.push({
    ts: Date.now(),
    url,
    method: req.method,
    authorization: req.headers.authorization ? String(req.headers.authorization).replace(/(Bearer\s+).+/, "$1••••") : "",
    xApiKey: req.headers["x-api-key"] ? "••••" : "",
    danger: req.headers["anthropic-dangerous-direct-browser-access"] || "",
    body: typeof body === "string" ? body.slice(0, 30000) : body,
  });
  if (log.length > 150) log.shift();
};

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization, x-api-key, anthropic-version, anthropic-dangerous-direct-browser-access, mcp-session-id, mcp-protocol-version",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Expose-Headers": "mcp-session-id",
  "Cache-Control": "no-store",
};

const json = (res, obj, status = 200) => {
  res.writeHead(status, { ...cors, "Content-Type": "application/json" });
  res.end(JSON.stringify(obj));
};
const sse = (res, chunks) => {
  res.writeHead(200, { ...cors, "Content-Type": "text/event-stream" });
  const enc = new TextEncoder();
  for (const c of chunks) res.write(enc.encode("data: " + JSON.stringify(c) + "\n\n"));
  res.write(enc.encode("data: [DONE]\n\n"));
  res.end();
};
const readBody = (req) => new Promise((resolve) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => resolve(raw));
});

const FINAL_CODE = `(() => {
  "use strict";
  const KEY = "fl-mod-tax-test";
  function yearly() {
    if (!state || state.dead) return;
    const amount = Number(state.money) || 0;
    if (amount >= 1000) {
      state.money = amount - 1000;
      state.cash = (Number(state.cash) || 0) + 1000;
      if (typeof say === "function") say("Workshop test: moved 1000 from bank to cash.");
      if (typeof renderStats === "function") renderStats();
    }
  }
  function hook() {
    const b = document.getElementById("ageBtn");
    if (b) b.addEventListener("click", () => setTimeout(yearly, 120));
    else setTimeout(hook, 200);
  }
  hook();
  if (window.MOD_SWITCH && MOD_SWITCH.menuRow) {
    MOD_SWITCH.menuRow("aippTestRow", 9, "Workshop test mod", "Installed by the real-condition test", () => {});
  }
})();`;

function openaiChunks(body) {
  const sys = (body.messages && body.messages[0] && body.messages[0].content) || "";
  const lastTool = [...(body.messages || [])].reverse().find((m) => m.role === "tool");
  const lastText = String((lastTool && lastTool.content) || "");
  if (/planning stage/i.test(sys)) {
    return { json: { choices: [{ message: { content: JSON.stringify({
      goal: "Move 1000 from bank to cash on each year",
      requirements: ["one complete JS file", "guard state"],
      apis: [{ name: "state.money", why: "bank balance" }, { name: "say", why: "life log" }, { name: "ageBtn", why: "yearly hook" }],
      steps: ["hook ageBtn", "check money", "update money and cash", "say and renderStats"],
      risks: ["state can be dead"], openQuestions: [],
    }) } }] } };
  }
  if (/strict reviewer|reviewer for NaBlooLife/i.test(sys)) {
    return { json: { choices: [{ message: { content: JSON.stringify({
      verdict: "fix",
      issues: [{ severity: "low", message: "Add a guard around renderStats (cosmetic, no rewrite needed)." }],
      fixedCode: null,
    }) } }] } };
  }
  if (/repair a NaBlooLife mod/i.test(sys)) {
    return { json: { choices: [{ message: { content: "```js\n" + FINAL_CODE + "\n```" } }] } };
  }
  if (body.stream === false) {
    return { json: { choices: [{ message: { content: "```js\n" + FINAL_CODE + "\n```" } }] } };
  }
  const toolCallRound = (name, args, id) => ({ choices: [{ delta: { tool_calls: [{ index: 0, id, type: "function", function: { name, arguments: JSON.stringify(args) } }] } }] });
  if (!lastTool) {
    return { chunks: [toolCallRound("validate_mod", { code: FINAL_CODE }, "call_local")] };
  }
  if (!/state\.money is/.test(lastText)) {
    const t = (body.tools || []).find((x) => /^mcp__/.test((x.function && x.function.name) || x.name || "") && /game_api$/.test((x.function && x.function.name) || x.name || ""));
    const name = t ? ((t.function && t.function.name) || t.name) : "mcp__srv__game_api";
    return { chunks: [toolCallRound(name, { query: "state" }, "call_mcp")] };
  }
  return { chunks: [{ choices: [{ delta: { content: "Here is the complete mod.\n```js\n" + FINAL_CODE + "\n```" } }] }] };
}

function anthropicChunks(body) {
  const sys = String(body.system || "");
  if (/planning stage/i.test(sys)) {
    return { json: { content: [{ type: "text", text: JSON.stringify({ goal: "Anthropic plan", requirements: [], apis: [{ name: "say", why: "log" }], steps: ["hook", "say"], risks: [], openQuestions: [] }) }], stop_reason: "end_turn" } };
  }
  if (/strict reviewer|repair a NaBlooLife mod/i.test(sys)) {
    return { json: { content: [{ type: "text", text: /repair/i.test(sys) ? "```js\n" + FINAL_CODE + "\n```" : JSON.stringify({ verdict: "pass", issues: [], fixedCode: null }) }], stop_reason: "end_turn" } };
  }
  if (body.stream === false) return { json: { content: [{ type: "text", text: "```js\n" + FINAL_CODE + "\n```" }], stop_reason: "end_turn" } };
  return { chunks: [
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Anthropic answer.\n```js\n" + FINAL_CODE + "\n```" } },
  ] };
}

function geminiChunks(body) {
  const sys = (body.systemInstruction && body.systemInstruction.parts || []).map((p) => p.text || "").join(" ");
  const text = JSON.stringify(body.contents || "");
  if (/planning stage/i.test(sys)) {
    return { chunks: [{ candidates: [{ content: { parts: [{ text: JSON.stringify({ goal: "Gemini plan", requirements: [], apis: [], steps: ["hook"], risks: [], openQuestions: [] }) }] } }] }] };
  }
  if (/strict reviewer|repair a NaBlooLife mod/i.test(sys)) {
    const t = /repair/i.test(sys) ? "```js\n" + FINAL_CODE + "\n```" : JSON.stringify({ verdict: "pass", issues: [], fixedCode: null });
    return { chunks: [{ candidates: [{ content: { parts: [{ text: t }] } }] }] };
  }
  if (text.includes("functionResponse")) {
    return { chunks: [{ candidates: [{ content: { parts: [{ text: "Gemini answer.\n```js\n" + FINAL_CODE + "\n```" }] } }] }] };
  }
  return { chunks: [{ candidates: [{ content: { parts: [{ functionCall: { name: "game_api", args: { query: "state" } }, thoughtSignature: "sig-test-123" }] } }] }] };
}

const TOOLS = [{
  name: "game_api",
  description: "Look up verified NaBlooLife globals",
  inputSchema: { type: "object", properties: { query: { type: "string" } } },
}];

const mime = (p) => {
  const e = path.extname(p).toLowerCase();
  return ({ ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml", ".woff": "font/woff", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".txt": "text/plain", ".tsv": "text/tab-separated-values" })[e] || "application/octet-stream";
};

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const pathname = decodeURIComponent(url.pathname);
  if (req.method === "OPTIONS") {
    res.writeHead(204, cors);
    return res.end();
  }
  if (pathname === "/api/log") return json(res, log);
  if (pathname === "/api/reset") {
    log.length = 0;
    return json(res, { ok: true });
  }
  if (pathname === "/sw.js") {
    res.writeHead(200, { ...cors, "Content-Type": "text/javascript" });
    return res.end("self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',()=>self.clients.claim());");
  }
  const raw = req.method === "POST" ? await readBody(req) : "";
  let body = {};
  if (pathname.startsWith("/mock/") || pathname === "/mcp") {
    try { body = JSON.parse(raw || "{}"); } catch {}
    record(req, pathname, raw);
  }
  if (pathname === "/mock/v1/models" || pathname === "/mock/anthropic/v1/models") return json(res, { data: [{ id: "mock-model" }] });
  if (pathname === "/mock/google/v1beta/models") return json(res, { models: [{ name: "models/mock-model", supportedGenerationMethods: ["generateContent"] }] });
  if (pathname === "/mock/v1/chat/completions") {
    const r = openaiChunks(body);
    return r.json ? json(res, r.json) : sse(res, r.chunks);
  }
  if (pathname === "/mock/anthropic/v1/messages") {
    const r = anthropicChunks(body);
    return r.json ? json(res, r.json) : sse(res, r.chunks);
  }
  if (pathname.startsWith("/mock/google/v1beta/models/")) {
    const bad = (body.contents || []).find((c) => !c || !Array.isArray(c.parts) || "content" in c);
    if (bad) {
      return json(res, {
        error: {
          code: 400,
          message: "Invalid JSON payload received. Unknown name \"content\" at 'contents[d]': Cannot find field.",
        },
      }, 400);
    }
    const missingSig = (body.contents || [])
      .flatMap((c) => c.parts || [])
      .find((p) => p && p.functionCall && !(p.thoughtSignature || p.thought_signature));
    if (missingSig) {
      return json(res, {
        error: {
          code: 400,
          message: "Function call is missing a thought_signature in functionCall parts. This is required for tools to work correctly.",
        },
      }, 400);
    }
    const r = geminiChunks(body);
    return sse(res, r.chunks);
  }
  if (pathname === "/mcp") {
    if (body.method === "initialize") return json(res, { jsonrpc: "2.0", id: body.id, result: { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "real-test-mcp", version: "1.0.0" } } });
    if (body.method === "notifications/initialized") return json(res, { ok: true });
    if (body.method === "tools/list") return json(res, { jsonrpc: "2.0", id: body.id, result: { tools: TOOLS } });
    if (body.method === "tools/call") return json(res, { jsonrpc: "2.0", id: body.id, result: { content: [{ type: "text", text: "state.money is the bank balance; state.cash is cash in hand. state.stats keys are Happiness, Health, Smarts, Looks (0..100)." }], isError: false } });
    return json(res, { jsonrpc: "2.0", id: body.id, error: { code: -32601, message: "method not found" } });
  }

  // Static game files.
  let file = path.join(ROOT, pathname === "/" ? "game.html" : pathname.replace(/^\/+/, ""));
  if (!path.resolve(file).startsWith(path.resolve(ROOT))) return json(res, { error: "forbidden" }, 403);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(ROOT, "index.html");
  if (!fs.existsSync(file)) return json(res, { error: "not found", file }, 404);
  res.writeHead(200, { ...cors, "Content-Type": mime(file) });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log("Real test server on http://localhost:" + PORT + " serving " + ROOT));
