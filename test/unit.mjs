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
assert.equal(I.STOCK_MODELS.length, 15, "stock list stays explicit");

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

console.log("unit tests passed (" + fs.statSync(path.join(root, "dist", "ai-mod-maker-plus.js")).size + " bytes)");
