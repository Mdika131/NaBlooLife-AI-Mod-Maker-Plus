// Concatenates the parts into one self-contained mod file.
// Usage: node scripts/build.mjs
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const partsDir = path.join(root, "src", "parts");
const files = fs.readdirSync(partsDir).filter((f) => /^\d\d-.*\.js$/.test(f)).sort();
const source = files.map((f) => fs.readFileSync(path.join(partsDir, f), "utf8").replace(/^\uFEFF/, "").trimEnd()).join("\n\n") + "\n";
const outDir = path.join(root, "dist");
fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, "ai-mod-maker-plus.js");
fs.writeFileSync(out, source, "utf8");
console.log("Built " + path.relative(root, out) + " (" + files.length + " parts, " + source.length + " bytes)");
