  /* ==========================================================================
   * Engine — plan → write (with tools) → review → optional repair.
   * One run at a time; every call uses a key the player supplied.
   * ========================================================================*/

  function activeProvider() {
    const id = chatProviderId();
    return providerById(id) || providerById(S.cfg.providerId) || null;
  }

  function activeModel() {
    return (S.chat && S.chat.model) || (activeProvider() && activeProvider().model) || "";
  }

  function activeMode() {
    return (S.chat && S.chat.mode) || S.cfg.mode || "deep";
  }

  /* BYOK only: the game removed its maker, so there is no built-in key to fall back to. */
  function ensureKeyedProvider() {
    return activeProvider();
  }

  function messageToNeutral(m, shortCode, includeImages) {
    const out = { role: m.role, content: String(m.content || "") };
    if (m.role === "user") {
      const images = [];
      let text = out.content;
      for (const a of m.atts || []) {
        if (!a) continue;
        if (a.k === "img" && /^data:image\//i.test(String(a.data || ""))) images.push(a.data);
        else if (a.k === "file") text += "\n\nFile " + a.name + ":\n```\n" + truncate(a.text || "", 12000) + "\n```";
        else if (a.k === "sticker") text += "\n[sticker: " + a.text + "]";
      }
      out.content = text;
      // Older turns must not resend the same base64 images on every request.
      if (images.length && includeImages !== false) out.images = images;
    } else if (m.role === "assistant") {
      const code = m.code || "";
      if (code) out.content += "\n```js\n" + (shortCode ? truncate(code, shortCode) : code) + "\n```";
    }
    return out;
  }

  function buildHistory(chat) {
    const limit = clamp(num(S.cfg.historyTurns, 10), 0, 30);
    const sliced = (chat.messages || []).slice(-limit);
    while (sliced.length > 1 && sliced[0].role !== "user") sliced.shift();
    let lastUser = -1;
    let lastCodeMsg = null;
    sliced.forEach((m, i) => {
      if (m.role === "user") lastUser = i;
      if (m.role === "assistant" && m.code) lastCodeMsg = m;
    });
    const configured = clamp(num(S.cfg && S.cfg.contextTokens, 32000), 4000, 200000);
    let metaCap = 0;
    try {
      metaCap = modelCapability(activeProvider(), activeModel()).contextTokens;
    } catch {}
    const budget = metaCap
      ? clamp(Math.min(configured, Math.max(4000, num(metaCap) - num(S.cfg && S.cfg.maxTokens, DEFAULT_MAX_TOKENS) - 1500)), 4000, 200000)
      : configured;
    const kept = [];
    let tokens = 0;
    const keptIdx = new Set();
    for (let i = sliced.length - 1; i >= 0; i--) {
      const m = sliced[i];
      const shortCode = m.role === "assistant" && m.code && m !== lastCodeMsg ? 2000 : 0;
      const neutral = messageToNeutral(m, shortCode, i === lastUser);
      const est = estimateTokens(JSON.stringify(neutral)) + ((neutral.images || []).length * 1200);
      if (kept.length && tokens + est > budget) break;
      kept.unshift(neutral);
      keptIdx.add(i);
      tokens += est;
    }
    while (kept.length > 1 && kept[0].role !== "user") kept.shift();
    const droppedReqs = sliced
      .filter((m, i) => !keptIdx.has(i) && m.role === "user" && String(m.content || "").trim())
      .map((m) => "- " + truncate(String(m.content).replace(/\s+/g, " "), 160));
    if (droppedReqs.length) {
      kept.unshift({
        role: "user",
        content: "[Earlier conversation compacted to fit the context budget. Earlier requests:\n" + droppedReqs.slice(-12).join("\n") + "]",
      });
    }
    return kept;
  }

  function buildHistorySafe() {
    try {
      return S.chat ? buildHistory(S.chat) : [];
    } catch {
      return [];
    }
  }

  function setStage(stage, extra) {
    if (!S.run) return;
    S.run.stage = stage;
    if (extra) S.run.stageExtra = extra;
    renderTick();
  }

  function renderTick() {
    if (!S.run || S.view !== "chat") return;
    if (S.streamTick) return;
    S.streamTick = requestAnimationFrame(() => {
      S.streamTick = 0;
      if (S.view === "chat") renderChat();
    });
  }

  function draftEvent(ev) {
    if (!S.run || !ev) return;
    if (ev.type === "text") S.run.draft.content += ev.delta;
    else S.run.draft.reasoning += ev.delta;
    // Split while streaming so the code card appears as soon as the fence closes.
    const split = splitAssistant(S.run.draft.content);
    S.run.draft.prose = split.prose;
    S.run.draft.code = split.code;
    S.run.draft.partial = split.partial;
    renderTick();
  }

  function normalizePlan(j) {
    if (!isObj(j)) return { goal: "Unknown", requirements: [], apis: [], steps: [], risks: [], openQuestions: [], raw: String(j || "").slice(0, 1200) };
    const arr = (v, n) => (Array.isArray(v) ? v.slice(0, n).map((x) => (typeof x === "string" ? x : JSON.stringify(x).slice(0, 240))) : []);
    return {
      goal: String(j.goal || j.title || "Implementation plan").slice(0, 300),
      requirements: arr(j.requirements, 6),
      apis: Array.isArray(j.apis)
        ? j.apis.slice(0, 6).map((a) => (isObj(a) ? { name: String(a.name || "").slice(0, 80), why: String(a.why || "").slice(0, 160) } : { name: String(a).slice(0, 80), why: "" }))
        : [],
      steps: arr(j.steps, 8),
      risks: arr(j.risks, 5),
      openQuestions: arr(j.openQuestions, 4),
    };
  }

  function normalizeReview(j, staticCheck) {
    if (!isObj(j)) return { verdict: "skip", issues: staticCheck.issues, skipped: true, fixedCode: null };
    const issues = Array.isArray(j.issues)
      ? j.issues.slice(0, 10).map((i) => (isObj(i) ? { severity: ["high", "medium", "low"].includes(i.severity) ? i.severity : "medium", message: String(i.message || "").slice(0, 240) } : { severity: "medium", message: String(i).slice(0, 240) }))
      : [];
    return {
      verdict: j.verdict === "fix" ? "fix" : "pass",
      issues: issues.concat(staticCheck.issues).slice(0, 12),
      fixedCode: typeof j.fixedCode === "string" && j.fixedCode.trim().length > 20 ? j.fixedCode : null,
      skipped: false,
    };
  }

  /* Planner/reviewer stages ask for JSON only. If the first reply is not
   * parseable JSON, retry once with the error spelled out (the pattern real
   * agent SDKs use for structured outputs) instead of shipping garbage. */
  async function completeJson(p, system, input, maxTokens, temperature, signal) {
    const ask = (extra) =>
      complete({
        provider: p,
        system,
        messages: [{ role: "user", content: input + extra }],
        maxTokens,
        temperature,
        signal,
      });
    const first = await ask("");
    const parsed = jsonFromText(first.text);
    if (parsed) return { json: parsed, text: first.text };
    const second = await ask("\n\nYour previous reply was not valid JSON. Reply with ONLY one JSON object now — no prose, no markdown fences.");
    return { json: jsonFromText(second.text), text: second.text || first.text };
  }

  async function planStage(p, chat, request, tools, signal) {
    const input = buildPlanInput(chat, request, tools);
    const r = await completeJson(p, PLANNER_SYSTEM, input, 1600, 0.2, signal);
    return normalizePlan(r.json || r.text);
  }

  async function critiqueStage(p, chat, request, plan, code, staticCheck, signal) {
    const input = buildCritiqueInput({ chat, request, plan, code, staticIssues: staticCheck.issues });
    const r = await completeJson(p, CRITIC_SYSTEM, input, 2600, 0.1, signal);
    return normalizeReview(r.json, staticCheck);
  }

  async function repairStage(p, code, issues, signal) {
    const res = await complete({
      provider: p,
      system: REPAIR_SYSTEM,
      messages: [{ role: "user", content: buildRepairInput({ code, issues }) }],
      maxTokens: Math.max(2500, num(S.cfg.maxTokens, DEFAULT_MAX_TOKENS)),
      temperature: 0.2,
      signal,
    });
    return extractCode(res.text);
  }

  /* Recovery for two common model habits: no code block at all, or a code
   * block cut off by the output limit. Both are cheap one-shot follow-ups and
   * only run when the normal write stage did not produce a usable file. */
  async function recoverCode(p, chat, writtenText, signal) {
    const lastUser = [...(chat.messages || [])].reverse().find((m) => m.role === "user");
    try {
      const res = await complete({
        provider: p,
        system:
          "Output code only. Write ONE complete NaBlooLife mod file in a single ```js code block. " +
          "Start with (() => { 'use strict'; ... })();. No prose, no headings, no explanation, no second block.",
        messages: [
          { role: "user", content: "Request: " + truncate(String((lastUser && lastUser.content) || ""), 3000) },
          { role: "assistant", content: truncate(String(writtenText || ""), 6000) },
          { role: "user", content: "That reply had no usable JavaScript file. Send the COMPLETE file now, first line to last, inside one ```js block." },
        ],
        maxTokens: Math.max(num(S.cfg.maxTokens, DEFAULT_MAX_TOKENS), 4096),
        temperature: 0.1,
        signal,
      });
      return extractCode(res.text);
    } catch {
      return "";
    }
  }

  const hitOutputLimit = (finish) => /length|max[_-]?tokens|maxoutputtokens/i.test(String(finish || ""));

  /* A single follow-up is not enough: a large mod can be cut several times.
   * Keep appending the missing tail until the file is structurally complete. */
  async function completeCode(p, partial, signal, reason) {
    let code = String(partial || "").trim();
    let cut = !!reason;
    let rounds = 0;
    for (; rounds < 3 && !isCompleteCode(code); rounds++) {
      let res;
      try {
        res = await complete({
          provider: p,
          system:
            "Continue JavaScript EXACTLY where it stops. Output only the missing lines. " +
            "Do not repeat received lines, do not restart the file, no prose. End with the final `})();`.",
          messages: [
            {
              role: "user",
              content:
                "This file was cut off" + (cut ? " by the output token limit" : "") + ". Continue from the exact last character.\n```js\n" +
                truncate(code, 14000) +
                "\n```",
            },
          ],
          maxTokens: Math.max(num(S.cfg.maxTokens, DEFAULT_MAX_TOKENS), 4096),
          temperature: 0.1,
          signal,
        });
      } catch {
        break;
      }
      let tail = String(res.text || "")
        .trim()
        .replace(/^```(?:js|javascript)?[ \t]*\r?\n/i, "")
        .replace(/```\s*$/, "")
        .trim();
      if (!tail) break;
      // Some models ignore "continue" and resend the whole file. A complete
      // replacement is fine; a second half-file is not.
      if (/^\s*\(?\s*(?:\(\s*\)\s*=>|function\s*\()/.test(tail)) {
        const own = extractCode(tail);
        if (own && isCompleteCode(own)) return { code: own, complete: true, rounds: rounds + 1 };
        break;
      }
      const re = /\)\s*\(\s*\)\s*;?/g;
      let m,
        last = null;
      while ((m = re.exec(tail))) last = m;
      if (last) tail = tail.slice(0, last.index + last[0].length).trim();
      // If the cut landed inside a string or identifier, a newline would
      // change the code. Only add one when the two halves are separate lines.
      const glue = /\s$/.test(code) || /^[\s}),;.'"\]]/.test(tail) ? "" : "\n";
      const candidate = code + glue + tail;
      if (candidate.length <= code.length) break;
      code = candidate;
      cut = hitOutputLimit(res.finish);
    }
    return { code, complete: isCompleteCode(code), rounds };
  }

  async function continueCode(p, partial, signal) {
    const r = await completeCode(p, partial, signal);
    return r.complete ? r.code : "";
  }

  /* The model sometimes answers a detailed request with generic boilerplate.
   * One correction round with the request verbatim fixes most of those. */
  async function rewriteForRequest(p, system, request, badCode, signal) {
    try {
      const res = await complete({
        provider: p,
        system:
          String(system || "") +
          "\n\nCORRECTION\n" +
          "- The previous file was unrelated boilerplate. It did not implement the request at all.\n" +
          "- Write a file that ACTUALLY implements every feature named in the request. Use the feature names in comments or identifiers.\n" +
          "- Never output a generic toolkit, utility scaffold, logger, ticker or placeholder.\n" +
          "- Output only the COMPLETE file in one ```js block.",
        messages: [
          { role: "user", content: "Request: " + truncate(String(request || ""), 5000) },
          { role: "assistant", content: truncate(String(badCode || ""), 5000) },
          { role: "user", content: "That file does not implement the request. Rewrite the complete mod for the request above now." },
        ],
        maxTokens: Math.max(num(S.cfg.maxTokens, DEFAULT_MAX_TOKENS), 4096),
        temperature: 0.2,
        signal,
      });
      let code = extractCode(res.text);
      if (!code || !matchesRequest(request, code)) return "";
      if (!isCompleteCode(code)) {
        const fixed = await completeCode(p, code, signal, hitOutputLimit(res.finish));
        code = fixed.complete ? fixed.code : "";
      }
      return code;
    } catch {
      return "";
    }
  }

  function newRunCheckpoint(chat, request, p) {
    const mode = activeMode();
    return {
      v: 1,
      request: String(request || ""),
      mode,
      providerId: p ? p.id : "",
      model: (chat && chat.model) || (p && p.model) || "",
      stage: mode === "fast" ? "write" : "plan",
      plan: null,
      system: "",
      messages: null,
      rounds: 0,
      toolLog: [],
      writtenText: "",
      prose: "",
      code: "",
      reasoning: "",
      usage: null,
      truncated: false,
      incomplete: false,
      irrelevant: false,
      rewritten: false,
      review: null,
      staticCheck: null,
      startedAt: Date.now(),
      updatedAt: Date.now(),
    };
  }

  function draftFromCheckpoint(cp) {
    const writing = cp.stage === "write";
    return {
      content: "",
      prose: writing ? "" : cp.prose || "",
      code: writing ? "" : cp.code || "",
      partial: false,
      reasoning: writing ? "" : cp.reasoning || "",
      plan: cp.plan || null,
      review: cp.review || null,
      toolLog: cp.toolLog || [],
    };
  }

  async function saveCheckpoint(chat, cp) {
    cp.updatedAt = Date.now();
    chat.resume = cp;
    await saveChat(chat);
  }

  async function toolLoop({ p, system, messages, tools, signal, checkpoint, onCheckpoint }) {
    let current = (messages || []).slice();
    let toolLog = (checkpoint.toolLog || []).slice();
    let reasoning = checkpoint.reasoning || "";
    let usage = checkpoint.usage || null;
    let collected = checkpoint.writtenText || "";
    let truncated = !!checkpoint.truncated;
    let toolResultChars = (checkpoint.toolLog || []).reduce((n, t) => n + String((t && t.result) || "").length, 0);
    const startRound = Math.max(0, num(checkpoint.rounds, 0));
    for (let round = startRound; round < MAX_TOOL_ROUNDS; round++) {
      checkpoint.rounds = round;
      checkpoint.messages = current;
      checkpoint.toolLog = toolLog;
      checkpoint.writtenText = collected;
      checkpoint.reasoning = reasoning;
      checkpoint.usage = usage;
      checkpoint.truncated = truncated;
      await onCheckpoint(checkpoint);
      setStage("write", tools.length ? "round " + (round + 1) : "");
      const res = await streamChat({
        provider: p,
        system,
        messages: current,
        tools,
        signal,
        onEvent: draftEvent,
      });
      reasoning += res.reasoning || "";
      usage = res.usage || usage;
      collected += res.text || "";
      if (hitOutputLimit(res.finish)) truncated = true;
      if (!res.toolCalls.length) {
        // `collected` already includes this round's text. Returning only
        // res.text would discard a file written in an earlier tool round.
        return { text: collected, reasoning, toolLog, usage, truncated };
      }
      const executed = [];
      for (const tc of res.toolCalls) {
        if (toolLog.length >= MAX_TOOL_CALLS) break;
        setStage("tool", (S.toolMap && S.toolMap[tc.name] && S.toolMap[tc.name].label) || tc.name);
        let result;
        try {
          result = await executeTool(tc.name, tc.args, signal);
        } catch (e) {
          result = { content: "Tool failed: " + String((e && e.message) || e), isError: true };
        }
        const allowance = Math.max(2000, 60000 - toolResultChars);
        result.content = truncate(String(result.content || ""), allowance);
        toolResultChars += result.content.length;
        toolLog.push({
          name: (S.toolMap && S.toolMap[tc.name] && S.toolMap[tc.name].label) || tc.name,
          args: tc.args,
          result: truncate(String(result.content || ""), MAX_TOOL_RESULT),
          isError: !!result.isError,
          ms: result.ms || 0,
          ts: Date.now(),
        });
        if (S.run) S.run.draft.toolLog = toolLog.slice();
        executed.push({ tc, result });
        renderTick();
      }
      if (!executed.length) return { text: collected, reasoning, toolLog, usage, truncated };
      current = current.concat([
        { role: "assistant", content: res.text || "", toolCalls: executed.map((x) => x.tc) },
        ...executed.map((x) => ({ role: "tool", toolCallId: x.tc.id, name: x.tc.name, content: x.result.content, isError: !!x.result.isError })),
      ]);
      checkpoint.rounds = round + 1;
      checkpoint.messages = current;
      checkpoint.toolLog = toolLog;
      checkpoint.writtenText = collected;
      checkpoint.reasoning = reasoning;
      checkpoint.usage = usage;
      checkpoint.truncated = truncated;
      await onCheckpoint(checkpoint);
    }
    checkpoint.messages = current;
    checkpoint.toolLog = toolLog;
    checkpoint.writtenText = collected;
    checkpoint.reasoning = reasoning;
    checkpoint.usage = usage;
    checkpoint.truncated = truncated;
    await onCheckpoint(checkpoint);
    setStage("write", "final");
    const res = await streamChat({ provider: p, system, messages: current, tools: [], signal, onEvent: draftEvent });
    if (hitOutputLimit(res.finish)) truncated = true;
    return {
      text: collected + (res.text || ""),
      reasoning: reasoning + (res.reasoning || ""),
      toolLog,
      usage: res.usage || usage,
      truncated,
    };
  }

  async function runTurn(chat, request, resume) {
    if (!chat) throw new Error("No chat to run.");
    const cp = resume || null;
    if (cp) {
      if (cp.providerId && S.cfg.providers[cp.providerId]) {
        S.cfg.providerId = cp.providerId;
        chat.providerId = cp.providerId;
      }
      if (cp.model) chat.model = cp.model;
      if (cp.mode) chat.mode = cp.mode;
      // Remove the error placeholders from failed attempts; the checkpoint and
      // the banner are the durable record.
      chat.messages = chat.messages.filter((m) => !(m.role === "assistant" && m.resumeError));
      for (let i = chat.messages.length - 1; i >= 0; i--) {
        const m = chat.messages[i];
        if (m.role === "assistant" && m.error) {
          chat.messages.splice(i, 1);
          break;
        }
        if (m.role === "user") break;
      }
    }
    const p = ensureKeyedProvider();
    if (!p) throw new Error("No provider selected.");
    if (!chat.model && !p.model) throw new Error("Pick a model in Settings.");
    if (p.type !== "google" && /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(p.base) === false && !p.key) {
      throw new Error("This profile needs an API key. Add your own key in Settings.");
    }
    const c = cp || newRunCheckpoint(chat, request, p);
    if (!["plan", "write", "review", "repair", "done"].includes(c.stage)) {
      c.stage = c.plan ? "write" : "plan";
    }
    c.providerId = p.id;
    c.model = chat.model || p.model;
    c.mode = c.mode || activeMode();
    chat.resume = c;
    const ctrl = new AbortController();
    S.run = {
      abort: ctrl,
      stage: c.stage,
      stageExtra: "",
      startedAt: Date.now(),
      draft: draftFromCheckpoint(c),
      checkpoint: c,
    };
    await saveChat(chat);
    renderChat();
    try {
      setStage("tools");
      await mcpConnectEnabled();
      const tools = allToolDefs();
      const mode = c.mode || activeMode();

      if (c.stage === "plan") {
        if (mode === "fast") {
          c.plan = null;
          c.stage = "write";
        } else {
          setStage("plan");
          c.plan = await planStage(p, chat, c.request, tools, ctrl.signal);
          c.stage = "write";
          S.run.draft.plan = c.plan;
        }
        await saveCheckpoint(chat, c);
        renderTick();
      }

      if (c.stage === "write") {
        if (!c.system) c.system = buildSystemPrompt(c.plan, tools);
        setStage("write");
        const written = await toolLoop({
          p,
          system: c.system,
          messages: c.messages || buildHistory(chat),
          tools,
          signal: ctrl.signal,
          checkpoint: c,
          onCheckpoint: () => saveCheckpoint(chat, c),
        });
        c.writtenText = written.text;
        c.reasoning = written.reasoning;
        c.usage = written.usage || null;
        c.toolLog = written.toolLog;
        c.truncated = !!written.truncated;
        let split = splitAssistant(written.text);
        c.code = split.code || extractCode(written.text);
        if (!c.code) {
          const recovered = await recoverCode(p, chat, written.text, ctrl.signal);
          if (recovered) {
            c.code = recovered;
            split = { ...split, code: recovered, partial: false };
          }
        }
        // A closed fence is not enough: finish any structurally incomplete
        // file, even when the provider reported a token-limit stop.
        if (c.code && (split.partial || c.truncated || !isCompleteCode(c.code))) {
          const fixed = await completeCode(p, c.code, ctrl.signal, c.truncated ? "length" : "");
          if (fixed.code && fixed.code.length > c.code.length) {
            c.code = fixed.code;
            split = { ...split, code: fixed.code, partial: !fixed.complete };
          }
          c.incomplete = !fixed.complete;
        }
        // Reject generic boilerplate that ignores the actual request.
        if (c.code && !matchesRequest(c.request, c.code)) {
          const rewritten = await rewriteForRequest(p, c.system, c.request, c.code, ctrl.signal);
          if (rewritten) {
            c.code = rewritten;
            c.rewritten = true;
            c.incomplete = false;
            split = { ...split, code: rewritten, partial: false };
          } else {
            c.irrelevant = true;
          }
        }
        if (!c.code && !split.prose) {
          split = {
            ...split,
            prose: "The model replied without a usable JavaScript file. Try again, pick another model, or switch from Deep to Fast mode.",
          };
        }
        c.prose = split.prose || (c.code ? "" : written.text.trim());
        const warnings = [];
        if (c.incomplete) warnings.push("Warning: this file still looks cut off. Raise Max tokens in Settings, or ask me to finish it.");
        if (c.irrelevant) warnings.push("Warning: the generated file may not match your request. Try again with a different model or a shorter request.");
        if (warnings.length) c.prose = (c.prose ? c.prose + "\n\n" : "") + warnings.join("\n");
        c.stage = c.code ? "review" : "done";
        S.run.draft.content = written.text;
        S.run.draft.code = c.code;
        S.run.draft.prose = c.prose;
        // The write state is no longer needed once the file is extracted.
        c.messages = null;
        c.writtenText = "";
        c.system = "";
        c.rounds = 0;
        await saveCheckpoint(chat, c);
      }

      if (c.stage === "review") {
        if (mode === "deep" && c.code) {
          setStage("review");
          const staticCheck = validateMod(c.code);
          c.staticCheck = staticCheck;
          const review = await critiqueStage(p, chat, c.request, c.plan, c.code, staticCheck, ctrl.signal);
          c.review = review;
          let applied = false;
          if (review.fixedCode) {
            const fixed = review.fixedCode.replace(/^```(?:js|javascript)?\s*\n/i, "").replace(/```\s*$/, "").trim();
            // A reviewer can return a snippet or a different mod entirely.
            // Never replace the working file with either.
            if (isCompleteCode(fixed) && matchesRequest(c.request, fixed)) {
              review.diff = summarizeDiff(c.code, fixed);
              c.code = fixed;
              review.fixed = true;
              applied = true;
            } else {
              review.fixedCode = null;
            }
          }
          if (applied) {
            review.fixedCode = null;
            const finalCheck = validateMod(c.code);
            review.static = finalCheck;
            review.issues = finalCheck.issues;
            if (!review.issues.length) review.verdict = "pass";
            c.stage = finalCheck.issues.some((i) => i.severity === "high") ? "repair" : "done";
          } else if ((review.verdict === "fix" || staticCheck.issues.some((i) => i.severity === "high")) && review.issues.length) {
            c.stage = "repair";
          } else {
            c.stage = "done";
          }
          S.run.draft.review = c.review;
          S.run.draft.code = c.code;
          await saveCheckpoint(chat, c);
        } else {
          const chk = validateMod(c.code);
          c.review = { verdict: "unchecked", issues: chk.issues, static: chk, skipped: true };
          c.stage = "done";
          await saveCheckpoint(chat, c);
        }
      }

      if (c.stage === "repair") {
        setStage("repair");
        const repaired = await repairStage(p, c.code, c.review.issues, ctrl.signal);
        if (repaired && isCompleteCode(repaired) && matchesRequest(c.request, repaired)) {
          c.review.diff = summarizeDiff(c.code, repaired);
          c.code = repaired;
          c.review.repaired = true;
        } else if (repaired) {
          c.review.repairRejected = true;
        }
        const finalCheck = validateMod(c.code);
        c.review.static = finalCheck;
        c.review.issues = finalCheck.issues;
        if (!c.review.issues.length) c.review.verdict = "pass";
        c.stage = "done";
        S.run.draft.review = c.review;
        S.run.draft.code = c.code;
        await saveCheckpoint(chat, c);
      }

      // The reviewer or repair stage can replace the file with a new snippet.
      if (c.code && !c.incomplete && !isCompleteCode(c.code)) {
        const fixed = await completeCode(p, c.code, ctrl.signal);
        if (fixed.complete) c.code = fixed.code;
        else {
          c.incomplete = true;
          c.prose = (c.prose ? c.prose + "\n\n" : "") + "Warning: this file still looks cut off. Raise Max tokens in Settings, or ask me to finish it.";
        }
      }

      const done = {
        id: uid("m"),
        role: "assistant",
        content: c.prose || "",
        code: c.code || "",
        reasoning: c.reasoning || "",
        plan: c.plan || null,
        review: c.review || null,
        toolLog: c.toolLog || [],
        providerId: c.providerId || p.id,
        model: c.model || activeModel(),
        mode: c.mode || mode,
        ts: Date.now(),
        usage: c.usage || null,
        stats: c.code ? validateMod(c.code).stats : null,
      };
      chat.messages.push(done);
      chat.resume = null;
      updateChatTitle(chat);
      await saveChat(chat);
    } catch (e) {
      const msg = String((e && e.message) || e);
      const draft = S.run && S.run.draft ? S.run.draft : null;
      chat.resume = c;
      chat.messages.push({
        id: uid("m"),
        role: "assistant",
        content: draft && draft.content ? draft.content : c.prose || "",
        error: true,
        resumeError: true,
        errorText: msg,
        toolLog: draft && draft.toolLog ? draft.toolLog : c.toolLog || [],
        ts: Date.now(),
        model: c.model || activeModel(),
      });
      await saveChat(chat);
      setStatus(msg.slice(0, 160));
      throw e;
    } finally {
      const finished = S.run;
      S.run = null;
      if (finished && finished.abort) {
        try {
          finished.abort.signal.removeEventListener("abort", () => {});
        } catch {}
      }
      renderChat();
    }
  }

  async function resumeRun() {
    const chat = S.chat;
    if (!chat || !chat.resume || S.run) return;
    try {
      await runTurn(chat, chat.resume.request || "", chat.resume);
    } catch (e) {
      setStatus(String((e && e.message) || e).slice(0, 160));
    }
  }

  async function discardResume() {
    const chat = S.chat;
    if (!chat || !chat.resume) return;
    chat.resume = null;
    await saveChat(chat);
    renderChat();
  }

  async function sendMessage(text, atts) {
    const content = String(text || "").trim();
    if (!content && !(atts && atts.length)) return;
    if (S.run) return toast("Still working", "Wait for the current reply to finish, or press Stop.");
    if (!S.ready) await loadBoot();
    const chat = await ensureChat();
    if (!keyReady()) {
      S.ui.draftText = content;
      S.ui.atts = (atts || []).slice();
      S.ui.tab = "provider";
      renderSettings();
      return toast("Add your API key first", "This standalone mod ships no key. Paste one in Settings → Provider, fetch models, then send again.");
    }
    if (!modelReady()) {
      S.ui.draftText = content;
      S.ui.atts = (atts || []).slice();
      S.ui.tab = "provider";
      renderSettings();
      return toast("Pick a model first", "Press Fetch models in Settings, choose one, then send again. Your draft is kept.");
    }
    const hasImage = (atts || []).some((a) => a && a.k === "img");
    if (hasImage) {
      const cap = modelCapability(activeProvider(), activeModel());
      if (cap.vision === false) {
        toast("Vision not supported", "The selected model does not accept images. Pick a vision model or remove the photo.");
        return;
      }
    }
    chat.resume = null; // a new request supersedes an interrupted one
    chat.messages.push({ id: uid("m"), role: "user", content, atts: atts || [], ts: Date.now(), providerId: provider().id, model: activeModel() });
    updateChatTitle(chat);
    await saveChat(chat);
    S.view = "chat";
    S.ui.chatStick = true;
    renderChat();
    await runTurn(chat, content);
  }

  function stopRun() {
    if (!S.run) return;
    try {
      S.run.abort.abort();
    } catch {}
    setStatus("Stopped.");
  }

  async function regenerateLast() {
    if (S.run) return;
    const chat = S.chat;
    if (!chat) return;
    const msgs = chat.messages;
    chat.resume = null;
    const lastAssistant = [...msgs].reverse().find((m) => m.role === "assistant");
    if (!lastAssistant) return;
    const idx = msgs.indexOf(lastAssistant);
    const removed = msgs.splice(idx, 1)[0];
    await saveChat(chat);
    renderChat();
    try {
      await runTurn(chat, "");
    } catch (e) {
      msgs.push(removed);
      await saveChat(chat);
      renderChat();
    }
  }
