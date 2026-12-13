  /* ==========================================================================
   * Tools — local helpers plus whatever the player connected over MCP.
   * ========================================================================*/

  /* Models are inconsistent about fences: some put the language and the code
   * on the same line, some return a small example before the real file.
   * Normalise the first case; always prefer a complete IIFE, not the first or
   * merely the longest block. */
  function normalizeFences(text) {
    return String(text == null ? "" : text).replace(
      /```(?:js|javascript)?[ \t]+(?=[^`\n])/gi,
      (m) => m.replace(/[ \t]+$/, "") + "\n",
    );
  }

  function codeBlocks(text) {
    const s = normalizeFences(text);
    return [...s.matchAll(/```(?:js|javascript)?[ \t]*\r?\n([\s\S]*?)```/gi)]
      .map((m) => ({ code: m[1].trim(), index: m.index, raw: m[0] }))
      .filter((b) => b.code);
  }

  /* A closed markdown fence is not proof the file is complete: the model can
   * close the fence mid-function. Walk delimiters (ignoring strings/comments)
   * and require the IIFE's closing `})();` before treating code as a file. */
  function isCompleteCode(code) {
    const s = String(code == null ? "" : code).trim();
    if (!s) return false;
    const pairs = { ")": "(", "]": "[", "}": "{" };
    const stack = [];
    let quote = "",
      escaped = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i],
        next = s[i + 1];
      if (quote) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === quote) quote = "";
        continue;
      }
      if (ch === "/" && next === "/") {
        const e = s.indexOf("\n", i + 2);
        i = e < 0 ? s.length : e - 1;
        continue;
      }
      if (ch === "/" && next === "*") {
        const e = s.indexOf("*/", i + 2);
        i = e < 0 ? s.length : e + 1;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") {
        quote = ch;
        continue;
      }
      if (ch === "(" || ch === "[" || ch === "{") stack.push(ch);
      else if (pairs[ch] && stack.pop() !== pairs[ch]) return false;
    }
    if (stack.length || quote) return false;
    if (!/^\s*\(?\s*(?:\(\s*\)\s*=>|function\s*\([^)]*\)\s*\{)/.test(s)) return false;
    const tail = s.replace(/(?:\/\/[^\n]*|\/\*[\s\S]*?\*\/)\s*$/, "").trim();
    return /\)\s*\(\s*\)\s*;?\s*$/.test(tail);
  }

  /* Prefer a complete file over a longer half-written one. */
  const iifeScore = (code) =>
    (isCompleteCode(code) ? 1000000 : 0) +
    (/^\s*\(\(\s*\)\s*=>/.test(code) ? 100000 : /^\s*\(?\s*function\s*\(/.test(code) ? 50000 : 0) +
    code.length;

  /* Guard against the failure mode where a model answers a detailed request
   * with unrelated generic scaffolding ("QoL Toolkit", logger, ticker, ...).
   * Only judge requests with enough content words to be meaningful. */
  const STOP_WORDS = new Set(
    ("a an the and or but if then than that this these those is are was were be been being do does did " +
      "have has had i you we they it its your our their my me us them to for of in on at by from with as " +
      "into about after before over under not no can could will would should may might must mod mods game " +
      "make makes made creating create want wants need needs please add also there here more some any all " +
      "one two very really what which who when where why how while because just like").split(" "),
  );
  function requestTerms(request) {
    const words = String(request || "")
      .toLowerCase()
      .match(/[a-z][a-z0-9+#.-]{2,}/g) || [];
    return [...new Set(words.filter((w) => !STOP_WORDS.has(w)))].slice(0, 14);
  }
  function matchesRequest(request, code) {
    const raw = String(request || "").trim();
    // "Improve the mod above", "fix it", "continue" refer to previous context;
    // their words are not expected to appear in the file.
    if (/^(?:improve|fix|update|change|rewrite|remove|keep|continue|regenerate|try again)\b/i.test(raw)) return true;
    const terms = requestTerms(raw);
    if (terms.length < 5) return true; // too short to judge fairly
    const text = String(code || "").toLowerCase();
    const hits = terms.filter((t) => text.includes(t)).length;
    return hits >= Math.max(1, Math.ceil(terms.length * 0.2));
  }

  /* Some models answer with a bare IIFE and no fence at all. Walk the braces
   * so nested blocks in the mod do not end the file early. */
  function findBareIife(text) {
    const s = String(text == null ? "" : text);
    const m = /\(\(\s*\)\s*=>\s*\{/.exec(s);
    if (!m) return "";
    let depth = 0,
      quote = "",
      escaped = false;
    for (let i = m.index + m[0].length - 1; i < s.length; i++) {
      const ch = s[i];
      if (quote) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === quote) quote = "";
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") quote = ch;
      else if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) {
          const end = /^\s*\)\s*\(\s*\)\s*;?/.exec(s.slice(i + 1));
          return end ? s.slice(m.index, i + 1 + end[0].length) : "";
        }
      }
    }
    return "";
  }

  function extractCode(text) {
    const blocks = codeBlocks(text);
    if (blocks.length) return blocks.sort((a, b) => iifeScore(b.code) - iifeScore(a.code))[0].code;
    const bare = findBareIife(text);
    if (bare) return bare;
    const trimmed = normalizeFences(text).trim().replace(/^```(?:js|javascript)?[ \t]*\r?\n/i, "").replace(/```\s*$/, "").trim();
    if (/^(?:\(\s*\)|function\s*\([^)]*\))\s*=>|^function\s*\(|^\(\(\s*\)/.test(trimmed) && trimmed.includes("{")) return trimmed;
    return "";
  }

  function splitAssistant(text) {
    const s = normalizeFences(text);
    const blocks = codeBlocks(s);
    if (!blocks.length) {
      const open = /```(?:js|javascript)?[ \t]*\r?\n/i.exec(s);
      if (!open) return { prose: s.trim(), code: "", partial: false };
      const rest = s.slice(open.index + open[0].length);
      return rest.trim()
        ? { prose: s.slice(0, open.index).trim(), code: rest.trim(), partial: true }
        : { prose: s.trim(), code: "", partial: false };
    }
    const best = blocks.slice().sort((a, b) => iifeScore(b.code) - iifeScore(a.code))[0];
    const prose = (s.slice(0, best.index) + "\n" + s.slice(best.index + best.raw.length))
      .replace(/```[\s\S]*?```/g, " ")
      .trim()
      .replace(/\n{3,}/g, "\n\n");
    return { prose, code: best.code, partial: false };
  }

  function validateMod(code) {
    const s = String(code == null ? "" : code);
    const issues = [];
    const add = (severity, message) => issues.push({ severity, message });
    if (!s.trim()) add("high", "No code was produced.");
    if (s.trim() && s.trim().length < 24) add("medium", "The file looks too short to be a working mod.");
    if (!/^\s*\(?\s*(?:\(\s*\)\s*=>|function\s*\([^)]*\)\s*\{)/.test(s)) add("medium", "Wrap the mod in an IIFE: (() => { 'use strict'; ... })();");
    if (!/['"]use strict['"]/.test(s)) add("low", "Missing 'use strict'.");
    if (/\beval\s*\(/.test(s)) add("high", "Uses eval(). A mod must not run decoded or dynamic code.");
    if (/new\s+Function\s*\(/.test(s)) add("high", "Uses new Function(). Same risk as eval.");
    if (/document\.write\s*\(/.test(s)) add("high", "Uses document.write().");
    if (/<script[^>]*\bsrc\s*=/i.test(s)) add("high", "Loads an external script.");
    if (/\bfetch\s*\(|XMLHttpRequest|navigator\.sendBeacon/.test(s)) add("medium", "Makes a network request. Mods should not need one.");
    if (/\bimport\s*\(/.test(s)) add("medium", "Uses dynamic import().");
    if (/localStorage\s*\.\s*setItem\s*\(\s*["'](?!fl-mod-)/.test(s)) add("low", "localStorage keys should start with fl-mod-.");
    if (!/typeof\s+[A-Za-z_$][\w$]*\s*(?:===|==)\s*['"]function['"]/.test(s)) add("low", "No typeof guards found for game globals.");
    if (/state\.\w+\s*(?:\+\+|--|\+=|-=|\*=|\/=)/.test(s) && !/Math\.(?:max|min)\s*\(/.test(s)) add("low", "Changes state; clamp stat values to 0..100 with Math.max/Math.min.");
    if (/```/.test(s)) add("medium", "The file still contains markdown backticks.");
    if (s.length > 120000) add("low", "Very large file. Keep the mod under 300 lines unless asked.");
    const syntax = s.trim() ? syntaxCheck(s) : "";
    if (syntax) add("high", syntax);
    const high = issues.filter((i) => i.severity === "high").length;
    return {
      ok: high === 0,
      issues,
      stats: { chars: s.length, lines: s ? s.split("\n").length : 0, tokens: estimateTokens(s) },
    };
  }

  function summarizeDiff(a, b) {
    const A = String(a || "").split("\n");
    const B = String(b || "").split("\n");
    const result = { added: 0, removed: 0, sample: [] };
    if (A.length * B.length > 4000000) {
      const setA = new Set(A),
        setB = new Set(B);
      const add = A.filter((l) => !setB.has(l)).length;
      const rem = B.filter((l) => !setA.has(l)).length;
      result.added = add;
      result.removed = rem;
      result.sample = B.filter((l) => !setA.has(l) && l.trim()).slice(0, 6);
      return result;
    }
    const n = A.length,
      m = B.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    let i = 0,
      j = 0;
    while (i < n && j < m) {
      if (A[i] === B[j]) {
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        result.removed++;
        if (result.sample.length < 6 && A[i].trim()) result.sample.push("− " + A[i].trim().slice(0, 100));
        i++;
      } else {
        result.added++;
        if (result.sample.length < 6 && B[j].trim()) result.sample.push("+ " + B[j].trim().slice(0, 100));
        j++;
      }
    }
    while (i < n) {
      result.removed++;
      i++;
    }
    while (j < m) {
      result.added++;
      j++;
    }
    return result;
  }

  function readUserModCode(id) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (v) => {
        if (!settled) {
          settled = true;
          resolve(v);
        }
      };
      try {
        const req = indexedDB.open("fl-mods", 1);
        req.onsuccess = () => {
          const db = req.result;
          try {
            if (!db.objectStoreNames.contains("code")) return done(null);
            const tx = db.transaction("code", "readonly");
            const g = tx.objectStore("code").get(id);
            tx.oncomplete = () => {
              const v = g.result;
              db.close();
              done(typeof v === "string" ? v : null);
            };
            tx.onerror = () => (db.close(), done(null));
          } catch {
            db.close();
            done(null);
          }
        };
        req.onerror = () => done(null);
        setTimeout(() => done(null), 3000);
      } catch {
        done(null);
      }
    });
  }

  /* Live Code lives in the same page as this mod. Its in-page API works on a phone,
   * in a browser tab or in an installed app — no Node bridge or token required. */
  function liveCodeApi() {
    const editor = window.NAB_LIVE_EDITOR;
    return editor && editor.inPage ? editor.inPage : null;
  }

  function liveCodeMissing() {
    return {
      content:
        "Live Code is not installed or its in-page API is not ready. Install dist/live-code.js as a Custom Mod Source and reload the game. " +
        "AI Mod Maker+ can then use Live Code files on any device without a bridge.",
      isError: true,
    };
  }

  async function approveLiveCode(name, args) {
    if (S.cfg.autoApproveTools || (S.cfg.localApprovedTools || []).includes(name)) return true;
    const pseudo = { name: "Live Code", autoApprove: false, approvedTools: (S.cfg.localApprovedTools || []).slice() };
    const ok = await approveTool(pseudo, name, args);
    if (pseudo.approvedTools.includes(name)) {
      S.cfg.localApprovedTools = pseudo.approvedTools.slice();
      await saveConfig();
    }
    return ok;
  }

  async function approveLocalRead(name, args) {
    if (S.cfg.autoApproveTools || (S.cfg.localApprovedTools || []).includes(name)) return true;
    const pseudo = { name: "This device", autoApprove: false, approvedTools: (S.cfg.localApprovedTools || []).slice() };
    const ok = await approveTool(pseudo, name, args);
    if (pseudo.approvedTools.includes(name)) {
      S.cfg.localApprovedTools = pseudo.approvedTools.slice();
      await saveConfig();
    }
    return ok;
  }

  const LOCAL_TOOLS = [
    {
      name: "game_api",
      description: "Look up the verified NaBlooLife globals, functions and hook patterns. Pass a query like 'state', 'jCard' or 'yearly'. Returns the relevant cheat-sheet lines.",
      parameters: { type: "object", properties: { query: { type: "string", description: "What to look up. Empty returns everything." } } },
      async run(args) {
        const q = String((args && args.query) || "").toLowerCase().trim();
        if (!q) return { content: API_CHEATSHEET, isError: false };
        const lines = API_CHEATSHEET.split("\n");
        const hits = lines.filter((l) => l.toLowerCase().includes(q));
        const context = hits.length
          ? hits.slice(0, 20).join("\n")
          : "No exact match for " + q + ". Only use APIs you are certain about; ask the player otherwise.\n\n" + API_CHEATSHEET.slice(0, 3000);
        return { content: context, isError: false };
      },
    },
    {
      name: "validate_mod",
      description: "Static-check a JavaScript mod before installing it. Reports eval/new Function, network calls, missing IIFE, unguarded globals and other issues. Does not run the code.",
      parameters: { type: "object", properties: { code: { type: "string", description: "The complete mod file." } } },
      async run(args) {
        return { content: JSON.stringify(validateMod(args && args.code), null, 2), isError: false };
      },
    },
    {
      name: "list_installed_mods",
      description: "List the mods installed on this device, with id, name, enabled state and size. No code is returned.",
      parameters: { type: "object", properties: {} },
      async run() {
        const list = window.FL_MODS_USER && typeof FL_MODS_USER.list === "function" ? FL_MODS_USER.list() : [];
        return {
          content: JSON.stringify(list.map((m) => ({ id: m.id, name: m.name || "", enabled: m.enabled !== false, size: m.size || 0, url: m.src || "" })), null, 2),
          isError: false,
        };
      },
    },
    {
      name: "read_installed_mod",
      description: "Read the saved code of one installed mod by id, so the model can extend or fix it. Only works for mods whose code is stored on the device.",
      parameters: { type: "object", properties: { id: { type: "string", description: "The mod id from list_installed_mods." } } },
      async run(args) {
        const id = String((args && args.id) || "");
        if (!id) return { content: "Missing id.", isError: true };
        const list = window.FL_MODS_USER && typeof FL_MODS_USER.list === "function" ? FL_MODS_USER.list() : [];
        const mod = list.find((m) => m.id === id);
        const code = await readUserModCode(id);
        if (!code) return { content: "No saved code for " + id + (mod && mod.src ? ". This mod loads from a URL." : "") + ".", isError: true };
        return { content: truncate(code, 60000), isError: false };
      },
    },
    {
      name: "live_code_status",
      description: "Check whether Live Code is available in this page and whether it is working on-device or through a bridge.",
      parameters: { type: "object", properties: {} },
      async run() {
        const api = liveCodeApi();
        if (!api) return liveCodeMissing();
        return { content: JSON.stringify(api.status(), null, 2), isError: false };
      },
    },
    {
      name: "live_code_list_files",
      description: "List Live Code workspace files on this device. Works without a bridge; no file contents are returned.",
      parameters: { type: "object", properties: {} },
      async run() {
        const api = liveCodeApi();
        if (!api) return liveCodeMissing();
        return { content: JSON.stringify(await api.listFiles(), null, 2), isError: false };
      },
    },
    {
      name: "live_code_read_file",
      description: "Read one file from the Live Code workspace by path. Use live_code_list_files first to find a path.",
      parameters: { type: "object", properties: { path: { type: "string", description: "Workspace path, for example mods/tax.js" } }, required: ["path"] },
      async run(args) {
        const api = liveCodeApi();
        if (!api) return liveCodeMissing();
        const path = String((args && args.path) || "").trim();
        if (!path) return { content: "Missing path.", isError: true };
        try {
          const file = await api.readFile(path);
          return { content: truncate(file.content, 60000), isError: false };
        } catch (e) {
          return { content: String((e && e.message) || e), isError: true };
        }
      },
    },
    {
      name: "live_code_write_file",
      description: "Create or overwrite a file in the Live Code workspace. Saves on this device when Live Code is in on-device mode.",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "Workspace path, for example mods/tax.js" },
          content: { type: "string", description: "Complete JavaScript file content" },
        },
        required: ["path", "content"],
      },
      async run(args) {
        const api = liveCodeApi();
        if (!api) return liveCodeMissing();
        const path = String((args && args.path) || "").trim();
        if (!path) return { content: "Missing path.", isError: true };
        const content = String((args && args.content) || "");
        const check = validateMod(content);
        if (!check.ok) return { content: "Live Code write blocked by validation:\n" + JSON.stringify(check.issues, null, 2), isError: true };
        if (!(await approveLiveCode("live_code_write_file", { path, bytes: content.length, preview: content.slice(0, 1200), validation: check.issues.slice(0, 3) }))) {
          return { content: "The player declined the Live Code write.", isError: true };
        }
        try {
          const written = await api.writeFile(path, content);
          return { content: JSON.stringify(written, null, 2), isError: false };
        } catch (e) {
          return { content: String((e && e.message) || e), isError: true };
        }
      },
    },
    {
      name: "live_code_run_file",
      description: "Run one file from the Live Code workspace with a soft reload, after static validation. Use only after writing the file.",
      parameters: { type: "object", properties: { path: { type: "string", description: "Workspace path to run" } }, required: ["path"] },
      async run(args) {
        const api = liveCodeApi();
        if (!api) return liveCodeMissing();
        const path = String((args && args.path) || "").trim();
        if (!path) return { content: "Missing path.", isError: true };
        let check = null;
        try {
          const file = await api.readFile(path);
          check = validateMod(file && file.content);
          if (!check.ok) return { content: "Live Code run blocked by validation:\n" + JSON.stringify(check.issues, null, 2), isError: true };
        } catch (e) {
          return { content: "Could not read the file before running: " + String((e && e.message) || e), isError: true };
        }
        if (!(await approveLiveCode("live_code_run_file", { path, validation: check ? check.issues.slice(0, 3) : [] }))) {
          return { content: "The player declined the Live Code run.", isError: true };
        }
        try {
          return { content: JSON.stringify(await api.runFile(path), null, 2), isError: false };
        } catch (e) {
          return { content: String((e && e.message) || e), isError: true };
        }
      },
    },
    {
      name: "live_code_console",
      description: "Read recent Live Code console entries, including runtime errors from the last run.",
      parameters: { type: "object", properties: { limit: { type: "number", description: "How many entries to return (1-200)." } } },
      async run(args) {
        const api = liveCodeApi();
        if (!api) return liveCodeMissing();
        const limit = Math.max(1, Math.min(200, Number((args && args.limit) || 50) || 50));
        return { content: JSON.stringify(api.getConsole(limit), null, 2), isError: false };
      },
    },
  ];

  /* Validate model-supplied tool arguments against the declared JSON schema
   * (required fields, basic types, enums). Returns a list of problems; an
   * empty list means the call may proceed to approval/execution. */
  function validateToolArgs(meta, args) {
    const problems = [];
    const schema = (meta && meta.parameters) || {};
    const props = isObj(schema.properties) ? schema.properties : {};
    const obj = isObj(args) ? args : {};
    for (const req of Array.isArray(schema.required) ? schema.required : []) {
      if (obj[req] === undefined || obj[req] === null || obj[req] === "") problems.push("Missing required parameter: " + req);
    }
    const typeOf = (v) => (Array.isArray(v) ? "array" : v === null ? "null" : typeof v);
    for (const [k, spec] of Object.entries(props)) {
      if (!(k in obj) || obj[k] === undefined) continue;
      const v = obj[k];
      const types = spec && spec.type ? (Array.isArray(spec.type) ? spec.type : [spec.type]) : [];
      const allowNull = types.includes("null");
      if (v !== null && types.length && !types.includes(typeOf(v)) && !(types.includes("number") && typeof v === "number")) {
        problems.push("Parameter " + k + " must be " + types.join("|") + ", got " + typeOf(v));
        continue;
      }
      if (v === null && !allowNull && types.length) problems.push("Parameter " + k + " must not be null");
      if (spec && Array.isArray(spec.enum) && v !== null && !spec.enum.includes(v)) {
        problems.push("Parameter " + k + " must be one of: " + spec.enum.join(", "));
      }
      if (spec && typeof spec.maxLength === "number" && typeof v === "string" && v.length > spec.maxLength) {
        problems.push("Parameter " + k + " is longer than " + spec.maxLength + " characters");
      }
    }
    if (schema.additionalProperties === false) {
      for (const k of Object.keys(obj)) if (!(k in props)) problems.push("Unexpected parameter: " + k);
    }
    return problems;
  }

  async function executeTool(name, args, signal) {
    const meta = (S.toolMap && S.toolMap[name]) || null;
    if (!meta) throw new Error("Unknown tool: " + name);
    const safeArgs = isObj(args) ? args : {};
    const argProblems = validateToolArgs(meta, safeArgs);
    if (argProblems.length) {
      return { content: "Invalid tool arguments. Fix these and try again:\n- " + argProblems.join("\n- "), isError: true, invalidArgs: true };
    }
    if (meta.kind === "local") {
      const tool = LOCAL_TOOLS.find((t) => t.name === meta.localName);
      if (!tool) throw new Error("Local tool missing: " + meta.localName);
      if (meta.localName === "read_installed_mod" || meta.localName === "live_code_read_file" || meta.localName === "live_code_console") {
        const gateArgs = meta.localName === "read_installed_mod" ? { id: safeArgs.id || "" } : { path: safeArgs.path || "", limit: safeArgs.limit || "" };
        if (!(await approveLocalRead(meta.localName, gateArgs))) return { content: "The player declined this read.", isError: true };
      }
      return tool.run(safeArgs, signal);
    }
    const server = (S.cfg.mcpServers || []).find((s) => s.id === meta.serverId);
    if (!server) throw new Error("MCP server for " + name + " was removed.");
    const ok = await approveTool(server, meta.realName, safeArgs);
    if (!ok) return { content: "The player declined this tool call.", isError: true };
    const started = Date.now();
    const result = await mcpCall(server, meta.realName, safeArgs);
    result.ms = Date.now() - started;
    result.label = meta.label;
    return result;
  }

  function sandboxSmokeTest(code) {
    return new Promise((resolve) => {
      try {
        if (!document || typeof document.createElement !== "function" || !("iframe" in document.createElement("iframe"))) {
          return resolve({ ok: true, skipped: true });
        }
      } catch {
        return resolve({ ok: true, skipped: true });
      }
      const errors = [];
      let done = false;
      let timer = 0;
      const frame = document.createElement("iframe");
      frame.setAttribute("sandbox", "allow-scripts");
      frame.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
      const finish = (v) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try {
          frame.remove();
        } catch {}
        resolve(v);
      };
      frame.onerror = () => finish({ ok: true, skipped: true });
      frame.onload = () => {
        try {
          const w = frame.contentWindow;
          if (!w || !w.document) return finish({ ok: true, skipped: true });
          w.addEventListener("error", (e) => errors.push(String((e && e.message) || (e && e.error) || "error").slice(0, 200)));
          try {
            w.fetch = () => Promise.reject(new Error("Network disabled in smoke test"));
          } catch {}
          try {
            w.XMLHttpRequest = undefined;
          } catch {}
          try {
            w.navigator.sendBeacon = () => false;
          } catch {}
          w.state = { age: 30, birthYear: 1996, money: 1000, cash: 100, dead: false, job: null, country: "Test", stats: { Happiness: 50, Health: 50, Smarts: 50, Looks: 50 }, family: [], cars: [] };
          w.say = () => {};
          w.renderStats = () => {};
          w.notice = () => {};
          w.jCard = () => {};
          w.play = () => {};
          w.MOD_SWITCH = { menuRow: () => {} };
          w.MOD_SOURCES = { register: () => true };
          const btn = w.document.createElement("button");
          btn.id = "ageBtn";
          w.document.body.appendChild(btn);
          const s = w.document.createElement("script");
          s.textContent = String(code == null ? "" : code);
          w.document.head.appendChild(s);
        } catch (e) {
          return finish({ ok: false, error: String((e && e.message) || e).slice(0, 200) });
        }
        setTimeout(() => finish(errors.length ? { ok: false, error: errors[0] } : { ok: true }), 300);
      };
      frame.srcdoc = "<!doctype html><html><head></head><body></body></html>";
      document.body.appendChild(frame);
      timer = setTimeout(() => finish(errors.length ? { ok: false, error: errors[0] } : { ok: true, skipped: true }), 1500);
    });
  }

  function syntaxCheck(code) {
    const api = window.FL_WORKSHOP && window.FL_WORKSHOP.api;
    if (!(api && typeof api.checkCode === "function")) {
      // Standalone/harness installs have no game API. A local compile still
      // catches a cut-off file; CSP may block it, which is not a code error.
      try {
        new Function(String(code == null ? "" : code));
        return "";
      } catch (e) {
        const m = String((e && e.message) || e);
        if (/unsafe eval|csp|content security|eval is not allowed/i.test(m)) return "";
        return "Syntax error: " + m.slice(0, 160);
      }
    }
    try {
      const err = api.checkCode(code);
      return typeof err === "string" ? err : "";
    } catch (e) {
      // A strict CSP can block new Function; that is not a code problem.
      if (/unsafe eval|csp|content security/i.test(String((e && e.message) || e))) return "";
      return "Could not check syntax: " + String((e && e.message) || e).slice(0, 160);
    }
  }

  function installGeneratedMod(code, name) {
    const check = validateMod(code);
    if (!check.ok) {
      const high = check.issues.filter((i) => i.severity === "high");
      throw new Error("Unsafe code: " + (high[0] ? high[0].message : "check failed"));
    }
    const syntax = syntaxCheck(code);
    if (syntax) throw new Error(syntax);
    if (!window.FL_MODS_USER || typeof FL_MODS_USER.add !== "function") throw new Error("The mod system is not loaded.");
    const clean = String(name || "AI mod").replace(/\s+/g, " ").slice(0, 44) || "AI mod";
    const id = FL_MODS_USER.add({ name: clean, code, size: code.length, enabled: true, ai: true, aipp: true, added: Date.now() });
    if (typeof FL_MODS_USER.inject === "function") FL_MODS_USER.inject({ id, name: clean, code });
    return { id, name: clean };
  }

  function updateChatTitle(chat) {
    if (!chat || !chat.titleAuto) return;
    const first = (chat.messages || []).find((m) => m.role === "user" && String(m.content || "").trim());
    if (!first) return;
    chat.title = String(first.content).replace(/\s+/g, " ").slice(0, 48);
  }
