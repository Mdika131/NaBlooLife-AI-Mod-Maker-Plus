// Fast unit checks without a browser: run the built file in a tiny VM stub.
// Usage: node test/unit.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";

const root = path.resolve(import.meta.dirname, "..");
const source = fs.readFileSync(path.join(root, "dist", "ai-mod-maker-plus.js"), "utf8");

const el = () => ({
  style: { setProperty() {}, removeProperty() {} },
  classList: { add() {}, remove() {}, toggle() {} },
  appendChild() {}, append() {}, remove() {}, addEventListener() {},
  setAttribute() {}, dataset: {},
});
const documentStub = {
  readyState: "loading",
  addEventListener() {},
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: () => el(),
  head: el(),
  body: el(),
};
const sandbox = {
  document: documentStub,
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  navigator: {},
  console: { log() {}, warn() {} },
  setTimeout, clearTimeout, setInterval, clearInterval,
  AbortController, TextDecoder, TextEncoder, Blob, URL,
  structuredClone, crypto: globalThis.crypto,
  fetch: async () => { throw new Error("no network in unit test"); },
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(source, sandbox);

const api = sandbox.window.AI_MOD_MAKER_PLUS;
assert.ok(api && api.internals, "mod did not expose internals");
const I = api.internals;

assert.equal(I.extractCode("intro\n```js\nconst a = 1;\n```\noutro"), "const a = 1;");
assert.equal(I.extractCode("no fence"), "");
const split = I.splitAssistant("Hello\n```js\nsay('x');\n```\nBye");
assert.equal(split.code, "say('x');");
assert.ok(split.prose.includes("Hello") && split.prose.includes("Bye"));
const partial = I.splitAssistant("Here:\n```js\n(() => {");
assert.equal(partial.partial, true);

// Models often send a small example first, or forget the newline after ```js.
const FULL = "(() => { 'use strict'; if (typeof say === 'function') say('full'); })();";
assert.equal(
  I.extractCode("Tiny\n```js\nsay('tiny');\n```\nFull\n```js\n" + FULL + "\n```"),
  FULL,
  "prefer the complete IIFE over an earlier snippet",
);
const best = I.splitAssistant("Tiny\n```js\nsay('tiny');\n```\nFull\n```js\n" + FULL + "\n```");
assert.equal(best.code, FULL);
assert.ok(!best.prose.includes("say('tiny')"), "snippet code stays out of prose");
assert.ok(best.prose.includes("Tiny") && best.prose.includes("Full"));
assert.equal(I.extractCode("```js " + FULL + " ```"), FULL, "same-line language tag");
assert.equal(I.extractCode("Here:\n" + FULL + "\nDone"), FULL, "bare IIFE without a fence");
const quoted = "(() => { 'use strict'; const s = '}'; if (typeof say === 'function') say(s); })();";
assert.equal(I.extractCode("```js\n" + quoted + "\n```"), quoted, "braces inside strings do not end the file");

// Completeness: a closed fence must not hide a half-written file.
assert.equal(I.isCompleteCode(FULL), true);
assert.equal(I.isCompleteCode("(() => { 'use strict'; if (typeof say === 'function') say('x');"), false);
assert.equal(I.isCompleteCode("(() => { 'use strict'; say('x'); })();\n// end"), true);
assert.equal(I.isCompleteCode("(() => { const s = '}'; say(s); })();"), true);
assert.equal(
  I.extractCode("```js\n(() => { 'use strict'; say('short'); })();\n```\n```js\n(() => { 'use strict'; say('long'); \n```"),
  "(() => { 'use strict'; say('short'); })();",
  "prefer the complete block over a longer truncated one",
);

// Relevance: generic boilerplate must be rejected for a detailed request.
const ask = "I want an Education+ mod where you can select which college to go to, real colleges, vocational and stem school types, a hard quiz for special admission tests, and gifted admission without a test.";
assert.equal(I.matchesRequest(ask, "(() => { 'use strict'; const MOD_ID = 'qol-toolkit'; startTicker(); })();"), false);
assert.equal(
  I.matchesRequest(ask, "(() => { 'use strict'; /* Education+ colleges, vocational, stem, quiz, gifted admission */ })();"),
  true,
);
assert.equal(I.matchesRequest("Make a mod that says hi", "(() => { 'use strict'; say('hi'); })();"), true);
assert.equal(I.hitOutputLimit("length"), true);
assert.equal(I.hitOutputLimit("stop"), false);

// "Improve/fix the mod above" refers to previous context, not to keywords
// that must appear in the file.
assert.equal(I.matchesRequest("Improve the mod above: keep the same feature, fix any issues, and return the complete file again.", FULL), true);

// Broken code must be rejected even when the game's syntax API is absent.
assert.ok(I.syntaxCheck("(() => { 'use strict'; say('x'; })();"), "local syntax fallback catches a cut-off file");
assert.equal(I.syntaxCheck(FULL), "");

// Exports advertised as "no keys" must not carry secrets in custom headers.
const exported = I.stripSecrets({
  providers: { c: { id: "c", key: "sk-secret", headers: { Authorization: "Bearer gateway-secret", "X-Trace": "1" } } },
  mcpServers: [{ id: "m", token: "mcp-secret", headers: { "X-Api-Key": "header-secret", Accept: "application/json" } }],
}, false, true);
assert.equal(exported.providers.c.key, "");
assert.equal(exported.providers.c.headers.Authorization, undefined);
assert.equal(exported.providers.c.headers["X-Trace"], "1");
assert.equal(exported.mcpServers[0].token, "");
assert.equal(exported.mcpServers[0].headers["X-Api-Key"], undefined);
const kept = I.stripSecrets({ providers: { c: { headers: { Authorization: "Bearer needed" } } }, mcpServers: [] }, true, false);
assert.equal(kept.providers.c.headers.Authorization, "Bearer needed", "local config keeps working headers");

// Old turns must not resend attachment images on every request.
sandbox.AI_MOD_MAKER_PLUS.state.cfg = { historyTurns: 10 };
const history = I.buildHistory({
  messages: [
    { role: "user", content: "first", atts: [{ k: "img", data: "data:image/jpeg;base64,OLD" }] },
    { role: "assistant", content: "ok" },
    { role: "user", content: "second", atts: [{ k: "img", data: "data:image/jpeg;base64,NEW" }] },
  ],
});
assert.equal(history[0].images, undefined, "old image is not resent");
assert.equal(history[2].images.length, 1, "latest image is sent");

assert.equal(I.jsonFromText('```json\n{"a":1}\n```').a, 1);
assert.equal(I.jsonFromText("not json"), null);

assert.ok(I.isChatModel("gemini-3.6-flash"));
assert.ok(I.isChatModel("gpt-4o-vision")); // image-to-text stays
assert.equal(I.isChatModel("dall-e-3"), false);
assert.equal(I.isChatModel("gpt-image-1"), false);
assert.equal(I.isChatModel("black-forest-labs/flux-dev"), false);
assert.equal(I.isChatModel("stability-ai/stable-diffusion-xl"), false);

for (const [id, p] of Object.entries(I.PROVIDER_PRESETS)) {
  assert.equal(p.model, "", id + " must not hardcode a model");
  assert.equal(p.models.length, 0, id + " must not hardcode a model list");
}
assert.equal(I.STOCK_MODELS_U.length, 15, "UnoRouter stock list stays explicit");
assert.equal(I.STOCK_MODELS_L.length, 36, "LiteRouter stock list stays explicit");
assert.equal(I.STOCK_MODELS.length, 36, "only LiteRouter stock models are offered (UnoRouter stock disabled by owner)");
assert.equal(I.STOCK_DEFAULT_MODEL, "l:deepseek-v4.1-flash:free", "stock defaults to LiteRouter");
const stockCfg = I.defaultConfig();
assert.equal(stockCfg.providerId, "stock-workshop", "stock profile is the default provider");
assert.equal(stockCfg.providers["stock-workshop"].model, I.STOCK_DEFAULT_MODEL);

// The game scrambles both keys with its own LCG + XOR routine. Decode the same way.
function scramble(text, seed) {
  const n = text.length;
  let x = seed >>> 0;
  const r = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0), x >>> 8);
  const k = [];
  for (let i = 0; i < n; i++) k.push(r() & 255);
  const p = [];
  for (let i = 0; i < n; i++) p.push(i);
  for (let i = n - 1; i > 0; i--) {
    const j = r() % (i + 1);
    const t = p[i];
    p[i] = p[j];
    p[j] = t;
  }
  const a = new Array(n);
  for (let i = 0; i < n; i++) a[p[i]] = ((text.charCodeAt(i) ^ k[i]) + (i * 7 + 13)) & 255;
  return a;
}
const plain = "sk-test-key-1234567890";
assert.equal(I.unscrambleKey(scramble(plain, 2654435761), 2654435761), plain);
assert.equal(I.keyFromScript('const AI_KEY = "sk-plain";', "AI_KEY"), "sk-plain");
assert.equal(I.keyFromScript('const AI_KEY_L = "sk-lite";', "AI_KEY"), "", "AI_KEY must not match AI_KEY_L");
assert.equal(I.keyFromScript("const AI_KEY = _d([" + scramble(plain, 7).join(",") + "], 7);", "AI_KEY"), plain);
assert.equal(I.keyFromScript("const AI_KEY = _d([1,2,3], 9);", "AI_KEY"), "", "a bad decode is rejected");

const stock = { ...stockCfg.providers["stock-workshop"], stockKeys: { unorouter: "sk-u", literouter: "sk-l" } };
const lite = I.stockRoute(stock, "l:deepseek-v4.1-flash:free");
assert.equal(lite.base, "https://api.literouter.com/v1");
assert.equal(lite.key, "sk-l");
assert.equal(lite.model, "deepseek-v4.1-flash:free", "l: prefix is stripped");
const uno = I.stockRoute(stock, "deepseek-v4.1-flash:free");
assert.equal(uno.base, "https://api.unorouter.com/v1");
assert.equal(uno.key, "sk-u");
assert.equal(uno.model, "deepseek-v4.1-flash:free");

assert.equal(I.resolveModel({ model: "profile-model" }, { model: "chat-model" }), "chat-model", "per-chat model wins");
assert.equal(I.resolveModel({ model: "profile-model" }, {}), "profile-model");
assert.equal(I.modelCapability({ modelMeta: { m1: { vision: false, tools: true } } }, "m1").vision, false);
assert.equal(I.modelCapability({ modelMeta: {} }, "unknown").vision, undefined);
const rl = new Error("rate limited");
rl.status = 429;
assert.equal(I.isRetryableError(rl), true);
const badReq = new Error("bad request");
badReq.status = 400;
assert.equal(I.isRetryableError(badReq), false);

const dirty = {
  id: "chat1",
  title: "x".repeat(500),
  resume: { system: "secret prompt" },
  messages: [
    { id: "m1", role: "system", content: "evil" },
    { id: "m2", role: "user", content: "y".repeat(200000), atts: [{ k: "img", data: "data:text/html;base64,PHNjcmlwdD4=" }, { k: "file", name: "a.txt", text: "z".repeat(200000) }] },
    { id: "m3", role: "assistant", content: "ok", code: "(() => {})();", toolLog: [{ name: "t", args: { a: 1 }, result: "r".repeat(50000) }] },
  ],
};
const clean = I.sanitizeImportedChat(dirty);
assert.equal(clean.resume, null);
assert.equal(clean.messages.length, 2, "system roles are dropped");
assert.equal(clean.messages[0].atts.length, 1, "non-image data URLs are dropped");
assert.ok(clean.messages[0].content.length <= 100000);
assert.ok(clean.messages[1].toolLog[0].result.length <= 20000);

api.state.cfg = I.defaultConfig();
api.state.cfg.contextTokens = 4000;
const histChat = { messages: [] };
for (let i = 0; i < 6; i++) {
  histChat.messages.push({ id: "u" + i, role: "user", content: "request " + i + " " + "x".repeat(4000), atts: [] });
  histChat.messages.push({ id: "a" + i, role: "assistant", content: "done", code: "/*" + "y".repeat(8000) + "*/" });
}
const hist = I.buildHistory(histChat);
assert.equal(hist[0].role, "user", "history never starts with assistant");

const safe = I.validateMod('(() => { "use strict"; if (typeof say === "function") say("hi"); })();');
assert.equal(safe.ok, true, JSON.stringify(safe.issues));
const bad = I.validateMod("eval('x'); fetch('https://x');");
assert.equal(bad.ok, false);
assert.ok(bad.issues.some((i) => /eval/.test(i.message)));

sandbox.window.FL_WORKSHOP = { api: { checkCode: (c) => (c.includes("@@bad@@") ? "The code has a syntax error: test marker" : "") } };
const syn = I.validateMod('(() => { "use strict"; @@bad@@ })();');
assert.ok(syn.issues.some((i) => i.severity === "high" && /syntax error/.test(i.message)), "syntax errors become high issues");

const diff = I.summarizeDiff("a\nb\nc", "a\nb\nd");
assert.equal(diff.added, 1);
assert.equal(diff.removed, 1);

const oa = I.toOpenAIMessages("SYS", [
  { role: "user", content: "hi", images: ["data:image/jpeg;base64,AAA"] },
  { role: "assistant", content: "", toolCalls: [{ id: "1", name: "t", args: { a: 1 } }] },
  { role: "tool", toolCallId: "1", name: "t", content: "ok" },
]);
assert.equal(oa[0].role, "system");
assert.equal(oa[1].content[1].type, "image_url");
assert.equal(oa[2].tool_calls[0].function.name, "t");
assert.equal(oa[3].role, "tool");

const an = I.toAnthropicMessages([
  { role: "assistant", content: "", toolCalls: [{ id: "1", name: "t", args: {} }] },
  { role: "tool", toolCallId: "1", name: "t", content: "ok" },
]);
assert.equal(an[0].content[0].type, "tool_use");
assert.equal(an[1].content[0].type, "tool_result");

const gm = I.toGoogleMessages([
  { role: "user", content: "first" },
  { role: "user", content: "second" },
  { role: "assistant", content: "", toolCalls: [{ id: "1", name: "t", args: {} }] },
  { role: "tool", toolCallId: "1", name: "t", content: "ok" },
]);
assert.equal(gm[0].role, "user");
assert.ok(Array.isArray(gm[0].parts), "Google contents must use parts");
assert.equal(gm[0].content, undefined, "Google contents must not use content");
assert.equal(gm[0].parts.length, 2, "consecutive user messages merge into parts");
assert.equal(gm[1].role, "model");
assert.ok(gm[1].parts[0].functionCall);
assert.ok(gm[2].parts[0].functionResponse);

const gsig = I.toGoogleMessages([{ role: "assistant", content: "", toolCalls: [{ id: "1", name: "t", args: {}, thoughtSignature: "sig-1" }] }]);
assert.equal(gsig[0].parts[0].thoughtSignature, "sig-1", "Gemini thoughtSignature is preserved");

api.state.cfg = I.defaultConfig();
const prompt = I.buildSystemPrompt({ goal: "x" }, [{ name: "tool1", description: "d" }]);
assert.ok(prompt.includes("x") && prompt.includes("tool1") && !prompt.includes("{{API}}"));

// In-page Live Code tools work without a bridge when Live Code is installed.
const liveTool = (name) => I.LOCAL_TOOLS.find((t) => t.name === name);
assert.ok(liveTool("live_code_status"), "live_code_status is registered");
assert.ok(liveTool("live_code_write_file"), "live_code_write_file is registered");
assert.ok(liveTool("live_code_run_file"), "live_code_run_file is registered");
sandbox.window.NAB_LIVE_EDITOR = null;
const missing = await liveTool("live_code_status").run({});
assert.equal(missing.isError, true, "Live Code tools report when the editor is not installed");
const liveFiles = new Map();
sandbox.window.NAB_LIVE_EDITOR = {
  inPage: {
    status: () => ({ available: true, mode: "local" }),
    listFiles: async () => [...liveFiles.keys()].map((path) => ({ path })),
    readFile: async (path) => ({ path, content: liveFiles.get(path) || "" }),
    writeFile: async (path, content) => { liveFiles.set(path, content); return { path, size: content.length }; },
    runFile: async (path) => ({ path, ok: true }),
    getConsole: () => [{ level: "log", text: "hello" }],
  },
};
api.state.cfg.autoApproveTools = true;
const liveStatus = JSON.parse((await liveTool("live_code_status").run({})).content);
assert.equal(liveStatus.mode, "local", "Live Code status tool reads the in-page API");
const liveWrite = JSON.parse((await liveTool("live_code_write_file").run({ path: "unit/a.js", content: "// hi" })).content);
assert.equal(liveWrite.path, "unit/a.js", "Live Code write tool targets the requested path");
const liveRead = await liveTool("live_code_read_file").run({ path: "unit/a.js" });
assert.equal(liveRead.content, "// hi", "Live Code read tool sees files written by the tool");
const liveList = JSON.parse((await liveTool("live_code_list_files").run({})).content);
assert.ok(liveList.some((f) => f.path === "unit/a.js"), "Live Code list tool sees the file");
const liveRun = JSON.parse((await liveTool("live_code_run_file").run({ path: "unit/a.js" })).content);
assert.equal(liveRun.ok, true, "Live Code run tool runs a file");
const liveConsole = JSON.parse((await liveTool("live_code_console").run({ limit: 5 })).content);
assert.ok(liveConsole.some((e) => e.text === "hello"), "Live Code console tool returns entries");

console.log("unit tests passed (" + fs.statSync(path.join(root, "dist", "ai-mod-maker-plus.js")).size + " bytes)");
