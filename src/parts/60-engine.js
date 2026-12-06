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

  /* If the chosen profile has no key but the Workshop's stock profile does,
   * use that instead of failing. The key is read from the game at runtime. */
  function ensureKeyedProvider() {
    const current = activeProvider();
    if (current && (current.key || (current.type !== "google" && /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(current.base)))) return current;
    const stock = S.cfg.providers["stock-workshop"];
    if (!stock || !stock.key) return current;
    S.cfg.providerId = stock.id;
    if (S.chat) {
      S.chat.providerId = stock.id;
      if (!isStockModel(chatModel())) S.chat.model = stock.model;
    }
    saveConfigSoon();
    if (S.chat) saveChatSoon(S.chat);
    return stock;
  }

  function messageToNeutral(m, shortCode) {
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
      if (images.length) out.images = images;
    } else if (m.role === "assistant") {
      const code = m.code || "";
      if (code) out.content += "\n```js\n" + (shortCode ? truncate(code, shortCode) : code) + "\n```";
    }
    return out;
  }

  function buildHistory(chat) {
    const limit = clamp(num(S.cfg.historyTurns, 10), 0, 30);
    const list = (chat.messages || []).slice(-limit);
    return list.map((m, i) => messageToNeutral(m, i < list.length - 1 ? 2000 : 0));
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

  async function planStage(p, chat, request, tools, signal) {
    const input = buildPlanInput(chat, request, tools);
    const res = await complete({
      provider: p,
      system: PLANNER_SYSTEM,
      messages: [{ role: "user", content: input }],
      maxTokens: 1600,
      temperature: 0.2,
      signal,
    });
    return normalizePlan(jsonFromText(res.text) || res.text);
  }

  async function critiqueStage(p, chat, request, plan, code, staticCheck, signal) {
    const input = buildCritiqueInput({ chat, request, plan, code, staticIssues: staticCheck.issues });
    const res = await complete({
      provider: p,
      system: CRITIC_SYSTEM,
      messages: [{ role: "user", content: input }],
      maxTokens: 2600,
      temperature: 0.1,
      signal,
    });
    return normalizeReview(jsonFromText(res.text), staticCheck);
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

  async function toolLoop({ p, system, messages, tools, signal }) {
    let current = messages.slice();
    const toolLog = [];
    let reasoning = "",
      usage = null,
      collected = "";
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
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
      if (!res.toolCalls.length) {
        return { text: res.text || collected, reasoning, toolLog, usage };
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
      if (!executed.length) return { text: res.text || collected, reasoning, toolLog, usage };
      current = current.concat([
        { role: "assistant", content: res.text || "", toolCalls: executed.map((x) => x.tc) },
        ...executed.map((x) => ({ role: "tool", toolCallId: x.tc.id, name: x.tc.name, content: x.result.content, isError: !!x.result.isError })),
      ]);
    }
    setStage("write", "final");
    const res = await streamChat({ provider: p, system, messages: current, tools: [], signal, onEvent: draftEvent });
    return { text: res.text || collected, reasoning: reasoning + (res.reasoning || ""), toolLog, usage: res.usage || usage };
  }

  async function runTurn(chat, request) {
    const p = ensureKeyedProvider();
    if (!p) throw new Error("No provider selected.");
    if (!p.model) throw new Error("Pick a model in Settings.");
    if (p.type !== "google" && /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(p.base) === false && !p.key) {
      throw new Error("This profile needs an API key. Use the Workshop stock profile, or add your own key in Settings.");
    }
    const ctrl = new AbortController();
    S.run = {
      abort: ctrl,
      stage: "starting",
      stageExtra: "",
      startedAt: Date.now(),
      draft: { content: "", prose: "", code: "", partial: false, reasoning: "", plan: null, review: null, toolLog: [] },
    };
    renderChat();
    try {
      setStage("tools");
      await mcpConnectEnabled();
      const tools = allToolDefs();
      const mode = activeMode();
      let plan = null;
      if (mode !== "fast") {
        setStage("plan");
        plan = await planStage(p, chat, request, tools, ctrl.signal);
        S.run.draft.plan = plan;
        renderTick();
      }
      setStage("write");
      const system = buildSystemPrompt(plan, tools);
      const written = await toolLoop({ p, system, messages: buildHistory(chat), tools, signal: ctrl.signal });
      const split = splitAssistant(written.text);
      let code = split.code || extractCode(written.text);
      let prose = split.prose || (code ? "" : written.text.trim());
      let review = null;

      if (mode === "deep" && code) {
        setStage("review");
        const staticCheck = validateMod(code);
        review = await critiqueStage(p, chat, request, plan, code, staticCheck, ctrl.signal);
        if (review.fixedCode) {
          const fixed = review.fixedCode.replace(/^```(?:js|javascript)?\s*\n/i, "").replace(/```\s*$/, "").trim();
          if (extractCode(fixed) || /\(/.test(fixed)) {
            review.diff = summarizeDiff(code, fixed);
            code = fixed;
            review.fixed = true;
          }
        } else if ((review.verdict === "fix" || staticCheck.issues.some((i) => i.severity === "high")) && review.issues.length) {
          setStage("repair");
          const repaired = await repairStage(p, code, review.issues, ctrl.signal);
          if (repaired) {
            review.diff = summarizeDiff(code, repaired);
            code = repaired;
            review.repaired = true;
          }
        }
        const finalCheck = validateMod(code);
        review.static = finalCheck;
        review.issues = finalCheck.issues;
        if (!review.issues.length) review.verdict = "pass";
      } else if (code && mode !== "deep") {
        review = { verdict: "unchecked", issues: validateMod(code).issues, static: validateMod(code), skipped: true };
      }

      const done = {
        id: uid("m"),
        role: "assistant",
        content: prose,
        code,
        reasoning: written.reasoning,
        plan,
        review,
        toolLog: written.toolLog,
        providerId: p.id,
        model: activeModel(),
        mode,
        ts: Date.now(),
        usage: written.usage || null,
        stats: code ? validateMod(code).stats : null,
      };
      chat.messages.push(done);
      updateChatTitle(chat);
      await saveChat(chat);
    } catch (e) {
      const msg = String((e && e.message) || e);
      const partial = S.run && S.run.draft ? S.run.draft : null;
      chat.messages.push({
        id: uid("m"),
        role: "assistant",
        content: partial && partial.content ? partial.content : "",
        error: true,
        errorText: msg,
        toolLog: partial && partial.toolLog ? partial.toolLog : [],
        ts: Date.now(),
        model: activeModel(),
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

  async function sendMessage(text, atts) {
    const content = String(text || "").trim();
    if (!content && !(atts && atts.length)) return;
    if (S.run) return toast("Still working", "Wait for the current reply to finish, or press Stop.");
    if (!S.ready) await loadBoot();
    const chat = await ensureChat();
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
