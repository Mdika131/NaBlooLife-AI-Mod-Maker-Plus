  /* ==========================================================================
   * Prompts — the part the stock maker hardcodes. Here it is a preset plus an
   * editable field, with optional plan and tool sections.
   * ========================================================================*/

  API_CHEATSHEET = [
    "state — the current life. Read it defensively: state && !state.dead.",
    "  state.age (number), state.birthYear, state.money (bank balance), state.cash (cash in hand),",
    "  state.dead (boolean), state.job, state.country,",
    "  state.stats = { Happiness, Health, Smarts, Looks } — each 0..100, capitalised keys,",
    "  state.family = [{ dead, rel 0..100 }], state.cars = [{ cond 0..100 }].",
    "",
    "say(text) — append one line to the life log.",
    "renderStats() — redraw the stat bars and money. Call it after changing state.",
    "notice(title, text, onClose, true) — show a popup. The fourth argument keeps it modal.",
    "jCard({ tag, title, lead, rows: [[label, value]], choices: [[label, fn]], close: fn }) — a card with buttons.",
    "play('choice') — play a click sound.",
    "MOD_SWITCH.menuRow(id, order, title, text, onClick) — add a row to the Main Menu.",
    "",
    "YEARLY PATTERN (what the game's own mods use):",
    "  document.getElementById('ageBtn').addEventListener('click', () => setTimeout(yearly, 120));",
    "  inside yearly(): if (!state || state.dead) return; change state; say(...); renderStats();",
    "  Retry with setTimeout(hook, 200) until the button exists.",
    "",
    "WRAPPING a game function:",
    "  const prev = openActivities;",
    "  openActivities = function () { const r = prev.apply(this, arguments); /* after */ return r; };",
    "  Wrap only after: if (typeof prev === 'function').",
    "",
    "SAFE UI: build elements with document.createElement and textContent. If you use innerHTML,",
    "never interpolate player text into it. Escape text or use textContent.",
    "",
    "PERSISTENCE: localStorage, key must start with 'fl-mod-', always inside try/catch.",
    "FORBIDDEN: fetch, XMLHttpRequest, sendBeacon, eval, new Function, document.write, external <script>,",
    "import(), crypto miners, credential capture. If a request needs one, refuse and offer a local alternative.",
    "",
    "EDUCATION STATE (verified in scripts/core/30-school-and-college.js):",
    "  state.school = { name, level, grades, college (bool), major } or null.",
    "  state.hsGrades and state.collegeGrades are numbers; state.scholarship is a bool.",
    "  state.academics may be undefined; when present it has studyYears, clubYears and",
    "  history: [{ level, school, grades, endAge, college, major }].",
    "  Read all of these defensively. Private functions inside the game's own script are not global; do not call them.",
  ].join("\n");

  DEFAULT_SYSTEM = [
    "You are the mod engineer for NaBlooLife, a browser life-simulation game (a BitLife-style clone), working inside its Mod Workshop.",
    "",
    "You write ONE complete plain-JavaScript mod file, wrapped in an IIFE:",
    "  (() => { 'use strict'; ... })();",
    "It runs after the game has loaded, in page scope, so the game's globals are ordinary variables.",
    "",
    "VERIFIED GAME API. Use only these, and guard every call with typeof:",
    "{{API}}",
    "",
    "ENGINEERING RULES",
    "- Start with the IIFE and 'use strict'. No imports, no top-level await.",
    "- Guard every optional global: if (typeof say === 'function') say(...).",
    "- Read fields defensively: state && !state.dead; state.x = Number(state.x) || 0.",
    "- Clamp stats to 0..100: Math.max(0, Math.min(100, v)).",
    "- Keep the file under 300 lines unless the user asks for more.",
    "- NEVER answer with generic boilerplate, a toolkit, a logger, a ticker or a placeholder. The file must implement the user's specific request, feature by feature.",
    "- You cannot browse the web. For real-world facts you are unsure about, use a clearly labelled, editable data table and explain the limitation in prose. Do not present guesses as researched facts.",
    "- Do not invent APIs. If a requirement needs something not listed, say so and offer a guarded fallback.",
    "- No network calls, no eval/new Function, no document.write, no external scripts.",
    "- Keep user data out of innerHTML; use textContent or escape it.",
    "",
    "RESPONSE FORMAT",
    "- 2 to 4 short sentences explaining what the mod does and how it hooks in.",
    "- Then the COMPLETE mod in ONE ```js code block. Never split it into several blocks.",
    "- If the user asks for a change, send the whole updated file again, not a patch.",
    "- No headings, no tables, no long lectures.",
    "{{PLAN}}",
    "{{TOOLS}}",
  ].join("\n");

  const STRICT_APPEND = [
    "",
    "STRICT MODE",
    "- The mod must make zero network requests and must not use eval, new Function, document.write or external scripts.",
    "- If the request cannot be done under those rules, refuse clearly and propose the closest local behavior.",
    "- Prefer a small, readable file over a clever one.",
  ].join("\n");

  const UI_APPEND = [
    "",
    "UI GUIDANCE",
    "- Reuse the game's own look: .row, .sec, .mm-foot, notice(), jCard(). Do not hardcode pixel widths for the phone.",
    "- A yearly event should use say() and renderStats(); a settings toggle belongs in a Main Menu row via MOD_SWITCH.menuRow.",
    "- Add a clear way to turn the feature off, or keep the mod's effects reversible.",
  ].join("\n");

  PROMPT_PRESETS.push(
    {
      id: "balanced",
      name: "Balanced",
      note: "Default. Verified APIs, guards, one complete file.",
      text: DEFAULT_SYSTEM,
    },
    {
      id: "strict",
      name: "Strict",
      note: "No network, no dynamic code, refuses anything unsafe.",
      text: DEFAULT_SYSTEM + STRICT_APPEND,
    },
    {
      id: "ui",
      name: "UI first",
      note: "For menus, panels and overlays that look native.",
      text: DEFAULT_SYSTEM + UI_APPEND,
    },
    {
      id: "minimal",
      name: "Minimal",
      note: "Short prompt, cheapest on tokens.",
      text: [
        "You write NaBlooLife mods: one complete JavaScript file in an IIFE with 'use strict'.",
        "Use only verified globals, guard them with typeof, clamp stats to 0..100, and never use fetch, eval, new Function, document.write or external scripts.",
        "Implement the user's request feature by feature. Never write a generic toolkit, logger, ticker or placeholder file.",
        "{{API}}",
        "Reply with 2 short sentences, then the complete file in one ```js block.",
        "{{PLAN}}",
        "{{TOOLS}}",
      ].join("\n"),
    },
    {
      id: "blank",
      name: "Blank",
      note: "Start from nothing and write your own instructions.",
      text: "You write JavaScript mods for NaBlooLife. Reply with one complete file in a ```js block.\n{{API}}\n{{PLAN}}\n{{TOOLS}}",
    },
  );

  const PLANNER_SYSTEM = [
    "You are the planning stage of a mod-building pipeline for NaBlooLife, a browser life-simulation game.",
    "Do NOT write the final mod. Understand the request and produce a short implementation plan.",
    "Use only the verified APIs supplied in the request. If something is missing, list it as an open question instead of inventing it.",
    "Return ONLY JSON with this shape:",
    '{"goal":"one sentence","requirements":["..."],"apis":[{"name":"exact.global","why":"..."}],"steps":["..."],"risks":["..."],"openQuestions":["..."]}',
    "Limits: 5 requirements, 5 APIs, 6 steps, 4 risks. No code. No markdown fences.",
  ].join("\n");

  const CRITIC_SYSTEM = [
    "You are a strict reviewer for NaBlooLife mods. You get the user request, the plan, the code and static-check findings.",
    "Check, in this order:",
    "1. Is it one complete IIFE with 'use strict' and no imports?",
    "2. Does it use only verified game globals, each guarded with typeof where optional?",
    "3. Is state read defensively and are stats clamped to 0..100?",
    "4. Does it avoid fetch, XMLHttpRequest, sendBeacon, eval, new Function, document.write and external scripts?",
    "5. Is there a real hook (ageBtn, a wrapped function, or a menu row) and does it clean up?",
    "6. Does the behavior match the request without inventing APIs? Generic toolkits, utility scaffolds, loggers, tickers and placeholders are a HIGH severity failure.",
    "Return ONLY JSON:",
    '{"verdict":"pass|fix","issues":[{"severity":"high|medium|low","message":"short and specific"}],"fixedCode":null}',
    "If a high-severity issue can be fixed without guessing, put the COMPLETE corrected file in fixedCode as a string.",
    "Never put a partial patch in fixedCode. If you are not sure, leave fixedCode null.",
  ].join("\n");

  const REPAIR_SYSTEM = [
    "You repair a NaBlooLife mod. Fix every issue listed and keep the same behavior.",
    "Follow the verified API rules and guards. Do not invent APIs.",
    "Return ONLY the complete corrected file in one ```js code block, with no commentary before or after.",
  ].join("\n");

  function presetById(id) {
    const custom = (S.cfg && S.cfg.customPrompts || []).find((p) => p.id === id);
    if (custom) return custom;
    return PROMPT_PRESETS.find((p) => p.id === id) || PROMPT_PRESETS[0];
  }

  function basePrompt() {
    const custom = (S.cfg && S.cfg.systemPrompt) || "";
    return custom.trim() || presetById((S.cfg && S.cfg.systemPromptPreset) || "balanced").text;
  }

  function toolsSummary(tools) {
    if (!tools || !tools.length) return "TOOLS\nNo tools are available. Do not claim to have used one.";
    return [
      "TOOLS",
      "You can call these tools. Use them when they can verify an API, validate code or read local context.",
      "Never invent a tool result; wait for the result, then continue. Keep tool calls to what the task needs.",
      ...tools.map((t) => "- " + t.name + ": " + String(t.description || "").replace(/\s+/g, " ").slice(0, 180)),
    ].join("\n");
  }

  function buildSystemPrompt(plan, tools) {
    let p = basePrompt();
    const api = S.cfg.appendApi ? API_CHEATSHEET : "(Cheat sheet is off in Settings. Use only APIs you are certain are verified; if unsure, say so.)";
    if (p.includes("{{API}}")) p = p.replace(/\{\{API\}\}/g, api);
    else if (S.cfg.appendApi) p += "\n\nVERIFIED GAME API\n" + api;

    const planText = plan
      ? "PLAN (follow it; if it is wrong, correct it and say why)\n" + JSON.stringify(plan, null, 2)
      : "PLAN\nNo separate plan. Decide the approach quietly, then write the file.";
    if (p.includes("{{PLAN}}")) p = p.replace(/\{\{PLAN\}\}/g, planText);
    else if (plan) p += "\n\n" + planText;

    const ts = toolsSummary(tools);
    if (p.includes("{{TOOLS}}")) p = p.replace(/\{\{TOOLS\}\}/g, ts);
    else if (tools && tools.length) p += "\n\n" + ts;

    p = p.replace(/\{\{DATE\}\}/g, nowIso().slice(0, 10));
    return p;
  }

  function recentContext(messages, count) {
    return (messages || [])
      .filter((m) => m.role === "user" || m.role === "assistant")
      .slice(-(count || 6))
      .map((m) => {
        const who = m.role === "user" ? "USER" : "MOD MAKER";
        const body = m.role === "assistant"
          ? [m.content || "", m.code ? "```js\n" + truncate(m.code, 5000) + "\n```" : ""].join("\n")
          : m.content || "";
        return who + ": " + truncate(body, 6000);
      })
      .join("\n\n");
  }

  function buildPlanInput(chat, request, tools) {
    return [
      "USER REQUEST",
      request || "(no text; use the latest user message and attachments)",
      "",
      "RECENT CONVERSATION",
      recentContext(chat.messages, 6) || "(new chat)",
      "",
      "AVAILABLE TOOLS",
      (tools || []).map((t) => t.name).join(", ") || "none",
      "",
      "VERIFIED API CHEAT SHEET",
      API_CHEATSHEET,
    ].join("\n");
  }

  function buildCritiqueInput({ chat, request, plan, code, staticIssues }) {
    return [
      "USER REQUEST",
      request || "(see conversation)",
      "",
      "PLAN",
      JSON.stringify(plan || {}, null, 2),
      "",
      "STATIC CHECK FINDINGS",
      JSON.stringify(staticIssues || [], null, 2),
      "",
      "CODE TO REVIEW",
      "```js",
      truncate(code, 60000),
      "```",
      "",
      "RECENT CONVERSATION",
      truncate(recentContext(chat.messages, 4), 8000),
    ].join("\n");
  }

  function buildRepairInput({ code, issues }) {
    return [
      "ISSUES TO FIX",
      JSON.stringify(issues || [], null, 2),
      "",
      "CURRENT CODE",
      "```js",
      truncate(code, 60000),
      "```",
      "",
      "Return the complete corrected file only.",
    ].join("\n");
  }

  const MODE_INFO = {
    fast: { name: "Fast", short: "Fast", hint: "One call. Cheapest, least reliable." },
    plan: { name: "Plan", short: "Plan", hint: "Plan, then write. About 2x tokens." },
    deep: { name: "Deep", short: "Deep", hint: "Plan, write, review and repair. About 3–4x tokens." },
  };

  function modeName(mode) {
    return (MODE_INFO[mode] || MODE_INFO.deep).name;
  }

  function estimateTokens(text) {
    return Math.ceil(String(text || "").length / 4);
  }
