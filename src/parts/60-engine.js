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

  async function continueCode(p, partial, signal) {
    try {
      const res = await complete({
        provider: p,
        system:
          "Continue JavaScript exactly where it stops. Output only the missing lines, ending with the closing IIFE. " +
          "No fences, no prose, and do not repeat the part you already received.",
        messages: [
          {
            role: "user",
            content: "This file was cut off:\n```js\n" + truncate(partial, 12000) + "\n```\nWrite only the rest, ending with })();",
          },
        ],
        maxTokens: Math.max(num(S.cfg.maxTokens, DEFAULT_MAX_TOKENS), 4096),
        temperature: 0.1,
        signal,
      });
      let tail = String(res.text || "")
        .trim()
        .replace(/^```(?:js|javascript)?[ \t]*\r?\n/i, "")
        .replace(/```\s*$/, "")
        .trim();
      const end = /\)\s*\(\s*\)\s*;?/.exec(tail);
      if (!end) return "";
      tail = tail.slice(0, end.index + end[0].length).trim();
      if (!tail || /\(\(\s*\)\s*=>/.test(tail) || tail.length > partial.length) return "";
      return partial + "\n" + tail;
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
    const startRound = Math.max(0, num(checkpoint.rounds, 0));
    for (let round = startRound; round < MAX_TOOL_ROUNDS; round++) {
      checkpoint.rounds = round;
      checkpoint.messages = current;
      checkpoint.toolLog = toolLog;
      checkpoint.writtenText = collected;
      checkpoint.reasoning = reasoning;
      checkpoint.usage = usage;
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
      if (!res.toolCalls.length) {
        // `collected` already includes this round's text. Returning only
        // res.text would discard a file written in an earlier tool round.
        return { text: collected, reasoning, toolLog, usage };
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
      if (!executed.length) return { text: collected, reasoning, toolLog, usage };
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
      await onCheckpoint(checkpoint);
    }
    checkpoint.messages = current;
    checkpoint.toolLog = toolLog;
    checkpoint.writtenText = collected;
    checkpoint.reasoning = reasoning;
    checkpoint.usage = usage;
    await onCheckpoint(checkpoint);
    setStage("write", "final");
    const res = await streamChat({ provider: p, system, messages: current, tools: [], signal, onEvent: draftEvent });
    return {
      text: collected + (res.text || ""),
      reasoning: reasoning + (res.reasoning || ""),
      toolLog,
      usage: res.usage || usage,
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
      throw new Error("This profile needs an API key. Use the Workshop stock profile, or add your own key in Settings.");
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
        let split = splitAssistant(written.text);
        c.code = split.code || extractCode(written.text);
        if (!c.code) {
          const recovered = await recoverCode(p, chat, written.text, ctrl.signal);
          if (recovered) {
            c.code = recovered;
            split = { ...split, code: recovered, partial: false };
          }
        } else if (split.partial) {
          const finished = await continueCode(p, c.code, ctrl.signal);
          if (finished) {
            c.code = finished;
            split = { ...split, code: finished, partial: false };
          }
        }
        if (!c.code && !split.prose) {
          split = {
            ...split,
            prose: "The model replied without a usable JavaScript file. Try again, pick another model, or switch from Deep to Fast mode.",
          };
        }
        c.prose = split.prose || (c.code ? "" : written.text.trim());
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
            if (extractCode(fixed) || /\(/.test(fixed)) {
              review.diff = summarizeDiff(c.code, fixed);
              c.code = fixed;
              review.fixed = true;
              applied = true;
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
        if (repaired) {
          c.review.diff = summarizeDiff(c.code, repaired);
          c.code = repaired;
          c.review.repaired = true;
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
