  /* ==========================================================================
   * Providers — bring your own key. Three wire formats: OpenAI-compatible
   * chat completions, Anthropic messages, and Google generateContent.
   * All of them are converted from/to one neutral message shape:
   *   {role:'user', content, images:[dataUrl]}
   *   {role:'assistant', content, toolCalls:[{id,name,args}]}
   *   {role:'tool', toolCallId, name, content, isError}
   * and one neutral tool shape: {name, description, parameters}.
   * ========================================================================*/

  function providerById(id) {
    return (S.cfg && S.cfg.providers[id]) || null;
  }

  function authHeaders(p) {
    const h = { "Content-Type": "application/json" };
    if (isObj(p.headers)) {
      for (const [k, v] of Object.entries(p.headers)) {
        if (k && typeof v === "string") h[k] = v;
      }
    }
    if (p.type === "anthropic") {
      if (p.key) h["x-api-key"] = p.key;
      h["anthropic-version"] = "2023-06-01";
      h["anthropic-dangerous-direct-browser-access"] = "true";
    } else if (p.type !== "google" && p.key) {
      h.Authorization = "Bearer " + p.key;
    }
    return h;
  }

  const baseUrl = (p) => String(p.base || "").replace(/\/+$/, "");

  /* The stock profile mirrors the game's two routers: ids prefixed with "l:"
   * go to LiteRouter with its own key, the rest to UnoRouter. The prefix is a
   * stock-maker marker and is never sent to the API. */
  function stockRoute(p, model) {
    const m = String(model || "");
    return { base: baseUrl(p), key: p && p.key, model: m };
  }

  function withQuery(url, p) {
    if (p.type !== "google") return url;
    return url + (url.includes("?") ? "&" : "?") + "key=" + encodeURIComponent(p.key || "");
  }

  function makeAbort(signal) {
    const ctrl = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      ctrl.abort();
    }, 180000);
    const onAbort = () => ctrl.abort();
    if (signal) {
      if (signal.aborted) ctrl.abort();
      else signal.addEventListener("abort", onAbort, { once: true });
    }
    return {
      signal: ctrl.signal,
      timedOut: () => timedOut,
      done() {
        clearTimeout(timer);
        if (signal) signal.removeEventListener("abort", onAbort);
      },
    };
  }

  function retryAfterMs(res, raw) {
    try {
      const h = res.headers && res.headers.get && res.headers.get("retry-after");
      if (h) {
        const n = Number(h);
        if (Number.isFinite(n)) return clamp(n * 1000, 0, 30000);
        const t = Date.parse(h);
        if (Number.isFinite(t)) return clamp(t - Date.now(), 0, 30000);
      }
    } catch {}
    const m = /retry[-_ ]after"?\s*[:=]?\s*"?(\d+(?:\.\d+)?)/i.exec(String(raw || ""));
    return m ? clamp(Number(m[1]) * 1000, 0, 30000) : 0;
  }

  const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);
  const isRetryableError = (e) => {
    if (!e || (e.message && /^Stopped\./.test(e.message))) return false;
    if (e.retryable === true) return true;
    if (e.status && RETRYABLE_STATUS.has(e.status)) return true;
    return /timed out|timeout|network|fetch failed|ECONNRESET|ETIMEDOUT|Failed to fetch|Load failed/i.test(String(e.message || e));
  };

  function fetchError(e, p, timedOut, userStopped) {
    let err;
    if (userStopped) err = new Error("Stopped.");
    else if (timedOut) err = new Error("The provider took too long to answer (3 minute limit).");
    else if (e && e.name === "AbortError") err = new Error("Stopped.");
    else if (e instanceof TypeError) {
      err = new Error(
        "Could not reach " + p.name + ". In a browser the provider must allow requests from " + host() +
          " (CORS). Check the base URL. " + String(e.message || ""),
      );
      err.retryable = true;
    } else err = new Error(String((e && e.message) || e));
    if (e && e.status) err.status = e.status;
    if (e && e.retryAfterMs) err.retryAfterMs = e.retryAfterMs;
    if (timedOut) err.retryable = true;
    return err;
  }

  async function providerError(res, p) {
    let raw = "";
    try {
      raw = await res.text();
    } catch {}
    let detail = raw;
    try {
      const j = JSON.parse(raw);
      detail = (j.error && (j.error.message || j.error)) || j.message || j.detail || raw;
    } catch {}
    detail = String(detail).replace(/\s+/g, " ").slice(0, 260);
    const s = res.status;
    let msg;
    if (s === 401) msg = "Key rejected (401). Check the key for " + p.name + ".";
    else if (s === 403) msg = "Access denied (403). The key may not have access to that model.";
    else if (s === 404) msg = "Endpoint or model not found (404). Check the base URL and model id.";
    else if (s === 429) msg = "Rate limit or no quota (429). Wait, change model, or add another key.";
    else if (s >= 500) msg = p.name + " had a server error (" + s + ").";
    else msg = p.name + " returned HTTP " + s + ".";
    if (detail && detail !== msg) msg += " " + detail;
    const err = new Error(msg);
    err.status = s;
    err.retryable = RETRYABLE_STATUS.has(s);
    err.retryAfterMs = retryAfterMs(res, raw);
    return err;
  }

  async function readSse(res, onData) {
    const ct = String((res.headers && res.headers.get && res.headers.get("content-type")) || "");
    if (!res.body || /application\/json/i.test(ct) || /text\/plain/i.test(ct)) {
      const text = await res.text();
      if (!text.trim()) return;
      if (/application\/json/i.test(ct) || /^\s*[\[{]/.test(text)) {
        try {
          onData(JSON.parse(text));
        } catch {
          onData({ raw: text.slice(0, 2000) });
        }
      } else {
        onData({ raw: text.slice(0, 2000) });
      }
      return;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buf = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      buf = buf.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
      let at;
      while ((at = buf.indexOf("\n\n")) >= 0) {
        const block = buf.slice(0, at);
        buf = buf.slice(at + 2);
        const data = block
          .split("\n")
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).trimStart())
          .join("\n");
        if (!data || data === "[DONE]") continue;
        let stop = false;
        try {
          stop = onData(JSON.parse(data)) === true;
        } catch {
          // keepalive / comment / non-JSON chunk
        }
        if (stop) {
          try {
            await reader.cancel();
          } catch {}
          return;
        }
      }
    }
    // Flush a final event that arrived without the trailing blank line.
    buf += decoder.decode();
    const tailData = buf
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .split("\n")
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trimStart())
      .join("\n")
      .trim();
    if (tailData && tailData !== "[DONE]") {
      try {
        onData(JSON.parse(tailData));
      } catch {}
    }
  }

  const reasoningModel = (model) => /(^|[^a-z])(o1|o3|o4|gpt-5|reasoner|reasoning|thinking)([^a-z]|$)/i.test(String(model || ""));

  function resolveModel(p, o) {
    return String((o && o.model) || (S.run && S.run.checkpoint && S.run.checkpoint.model) || (p && p.model) || "");
  }

  function modelCapability(p, model) {
    const meta = (p && p.modelMeta && p.modelMeta[String(model || "")]) || {};
    return { vision: meta.vision, tools: meta.tools, text: meta.text, contextTokens: meta.contextTokens };
  }

  function sleepAbort(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal && signal.aborted) return reject(new Error("Stopped."));
      const t = setTimeout(resolve, ms);
      if (signal)
        signal.addEventListener(
          "abort",
          () => {
            clearTimeout(t);
            reject(new Error("Stopped."));
          },
          { once: true },
        );
    });
  }

  function toOpenAIMessages(system, messages) {
    const out = [];
    if (system) out.push({ role: "system", content: system });
    for (const m of messages || []) {
      if (m.role === "user") {
        const images = (m.images || []).map(dataUrlParts).filter(Boolean);
        if (images.length) {
          out.push({
            role: "user",
            content: [
              { type: "text", text: m.content || "(image)" },
              ...images.map((i) => ({ type: "image_url", image_url: { url: "data:" + i.mime + ";base64," + i.data } })),
            ],
          });
        } else out.push({ role: "user", content: String(m.content || "") });
      } else if (m.role === "assistant") {
        const msg = { role: "assistant", content: m.content || null };
        if (m.toolCalls && m.toolCalls.length) {
          msg.tool_calls = m.toolCalls.map((tc) => ({
            id: tc.id,
            type: "function",
            function: { name: tc.name, arguments: JSON.stringify(tc.args || {}) },
          }));
        }
        out.push(msg);
      } else if (m.role === "tool") {
        out.push({ role: "tool", tool_call_id: m.toolCallId, content: truncate(String(m.content || ""), MAX_TOOL_RESULT) });
      }
    }
    return out;
  }

  function dataUrlParts(url) {
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(String(url || ""));
    if (!m) return null;
    return { mime: m[1] || "image/jpeg", base64: !!m[2], data: m[3] };
  }

  function mergeContent(out, role, blocks) {
    if (!blocks.length) return;
    const last = out[out.length - 1];
    if (last && last.role === role && Array.isArray(last.content)) last.content.push(...blocks);
    else out.push({ role, content: blocks });
  }

  /* Google uses `parts`, not `content`. Keeping this separate from
   * mergeContent() is what the Gemini 400 was about. */
  function mergeParts(out, role, parts) {
    if (!parts.length) return;
    const last = out[out.length - 1];
    if (last && last.role === role && Array.isArray(last.parts)) last.parts.push(...parts);
    else out.push({ role, parts });
  }

  function toAnthropicMessages(messages) {
    const out = [];
    const list = messages || [];
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (m.role === "user") {
        const blocks = [];
        if (m.content) blocks.push({ type: "text", text: String(m.content) });
        for (const img of (m.images || []).map(dataUrlParts).filter(Boolean)) {
          blocks.push({ type: "image", source: { type: "base64", media_type: img.mime, data: img.data } });
        }
        mergeContent(out, "user", blocks);
      } else if (m.role === "assistant") {
        const blocks = [];
        if (m.content) blocks.push({ type: "text", text: String(m.content) });
        for (const tc of m.toolCalls || []) {
          blocks.push({ type: "tool_use", id: tc.id, name: tc.name, input: isObj(tc.args) ? tc.args : {} });
        }
        mergeContent(out, "assistant", blocks);
      } else if (m.role === "tool") {
        const results = [];
        let j = i;
        while (j < list.length && list[j].role === "tool") {
          const t = list[j];
          results.push({
            type: "tool_result",
            tool_use_id: t.toolCallId,
            content: truncate(String(t.content || ""), MAX_TOOL_RESULT),
            is_error: !!t.isError,
          });
          j++;
        }
        mergeContent(out, "user", results);
        i = j - 1;
      }
    }
    return out;
  }

  function toGoogleMessages(messages) {
    const out = [];
    const list = messages || [];
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (m.role === "user") {
        const parts = [];
        if (m.content) parts.push({ text: String(m.content) });
        for (const img of (m.images || []).map(dataUrlParts).filter(Boolean)) {
          parts.push({ inlineData: { mimeType: img.mime, data: img.data } });
        }
        mergeParts(out, "user", parts);
      } else if (m.role === "assistant") {
        const parts = [];
        if (m.content) parts.push({ text: String(m.content) });
        for (const tc of m.toolCalls || []) {
          const part = { functionCall: { name: tc.name, args: isObj(tc.args) ? tc.args : {} } };
          // Gemini 3 requires the signature from the original functionCall part.
          if (tc.thoughtSignature) part.thoughtSignature = tc.thoughtSignature;
          parts.push(part);
        }
        mergeParts(out, "model", parts);
      } else if (m.role === "tool") {
        const parts = [];
        let j = i;
        while (j < list.length && list[j].role === "tool") {
          const t = list[j];
          parts.push({ functionResponse: { name: t.name || "tool", response: { result: truncate(String(t.content || ""), MAX_TOOL_RESULT) } } });
          j++;
        }
        mergeParts(out, "user", parts);
        i = j - 1;
      }
    }
    return out;
  }

  function parseToolArgs(str) {
    if (str == null || str === "") return {};
    if (isObj(str)) return str;
    try {
      const v = JSON.parse(String(str));
      return isObj(v) ? v : { value: v };
    } catch {
      return { _invalidJson: String(str).slice(0, 500) };
    }
  }

  function finishCalls(map) {
    return [...map.values()].map((c) => ({
      id: c.id || uid("call"),
      name: c.name || "unknown_tool",
      args: parseToolArgs(c.args || ""),
      ...(c.thoughtSignature ? { thoughtSignature: c.thoughtSignature } : {}),
    }));
  }

  function toolDefsOpenAI(tools) {
    return (tools || []).map((t) => ({
      type: "function",
      function: { name: t.name, description: String(t.description || "").slice(0, 900), parameters: t.parameters || { type: "object", properties: {} } },
    }));
  }
  function toolDefsAnthropic(tools) {
    return (tools || []).map((t) => ({
      name: t.name,
      description: String(t.description || "").slice(0, 900),
      input_schema: t.parameters || { type: "object", properties: {} },
    }));
  }
  function toolDefsGoogle(tools) {
    return (tools || []).map((t) => ({
      name: t.name,
      description: String(t.description || "").slice(0, 900),
      parameters: t.parameters || { type: "object", properties: {} },
    }));
  }

  /* ------------------------------------------------------------- OpenAI style */

  async function streamOpenAI(o) {
    const p = o.provider,
      ab = makeAbort(o.signal);
    const streaming = o.stream !== false;
    const route = stockRoute(p, resolveModel(p, o));
    const model = route.model;
    const body = {
      model,
      messages: toOpenAIMessages(o.system, o.messages),
      stream: streaming,
    };
    const officialOpenAI = /api\.openai\.com/i.test(String(p.base || ""));
    if (officialOpenAI && reasoningModel(model)) {
      if (!o._noTemperature) body.temperature = 1;
      body.max_completion_tokens = clamp(num(o.maxTokens, S.cfg.maxTokens), 256, 32000);
    } else {
      if (!o._noTemperature) body.temperature = clamp(num(o.temperature, S.cfg.temperature), 0, 2);
      body.max_tokens = clamp(num(o.maxTokens, S.cfg.maxTokens), 256, 32000);
    }
    if (o.tools && o.tools.length) {
      body.tools = toolDefsOpenAI(o.tools);
      // No tool_choice: several compatible endpoints reject it but accept tools.
    }
    if (S.cfg.nativeReasoning && p.type === "openai" && /openrouter\.ai|unorouter\.com|literouter\.com|chutes/i.test(String(p.base || "") + " " + String(p.id || ""))) {
      body.reasoning = { effort: S.cfg.reasoningEffort || "medium" };
    }
    // No response_format: several free OpenAI-compatible endpoints reject it.
    // The planner/reviewer prompts already ask for JSON-only output.

    try {
      const res = await fetch(route.base + "/chat/completions", { method: "POST", headers: authHeaders({ ...p, key: route.key }), body: JSON.stringify(body), signal: ab.signal });
      if (!res.ok) throw await providerError(res, p);
      let text = "",
        reasoning = "",
        finish = "",
        usage = null;
      const calls = new Map();
      await readSse(res, (j) => {
        if (!j || j.raw) return;
        if (j.error) throw new Error(String(j.error.message || j.error));
        if (j.usage) usage = j.usage;
        const ch = j.choices && j.choices[0];
        if (!ch) return;
        if (ch.finish_reason) finish = ch.finish_reason;
        const delta = ch.delta || {};
        const add = (v) => {
          if (typeof v === "string" && v) {
            text += v;
            if (o.onEvent) o.onEvent({ type: "text", delta: v });
          }
        };
        add(delta.content);
        const r = delta.reasoning || delta.reasoning_content;
        if (typeof r === "string" && r) reasoning += r;
        if (r && o.onEvent) o.onEvent({ type: "reasoning", delta: r });
        for (const tc of delta.tool_calls || []) {
          const idx = tc.index == null ? 0 : tc.index;
          const prev = calls.get(idx) || { id: "", name: "", args: "" };
          if (tc.id) prev.id = tc.id;
          if (tc.function && tc.function.name) prev.name += tc.function.name;
          if (tc.function && tc.function.arguments) prev.args += tc.function.arguments;
          calls.set(idx, prev);
        }
        // Non-streaming shape, or providers that ignore stream:true.
        const msg = ch.message;
        if (msg) {
          add(msg.content);
          const mr = msg.reasoning || msg.reasoning_content;
          if (mr) reasoning += String(mr);
          for (const tc of msg.tool_calls || []) {
            const idx = tc.index == null ? calls.size : tc.index;
            calls.set(idx, { id: tc.id || uid("call"), name: (tc.function && tc.function.name) || "unknown_tool", args: (tc.function && tc.function.arguments) || "" });
          }
        }
      });
      return { text, reasoning, toolCalls: finishCalls(calls), finish, usage };
    } catch (e) {
      throw fetchError(e, p, ab.timedOut(), !!(o.signal && o.signal.aborted));
    } finally {
      ab.done();
    }
  }

  /* ------------------------------------------------------------ Anthropic */

  async function streamAnthropic(o) {
    const p = o.provider,
      ab = makeAbort(o.signal);
    const streaming = o.stream !== false;
    let maxTokens = clamp(num(o.maxTokens, S.cfg.maxTokens), 1024, 32000);
    let temperature = clamp(num(o.temperature, S.cfg.temperature), 0, 1);
    const body = {
      model: resolveModel(p, o),
      max_tokens: maxTokens,
      system: o.system || "",
      messages: toAnthropicMessages(o.messages),
      stream: streaming,
    };
    if (o.tools && o.tools.length) body.tools = toolDefsAnthropic(o.tools);
    if (S.cfg.nativeReasoning && !o._noThinking) {
      body.thinking = { type: "enabled", budget_tokens: clamp(Math.floor(maxTokens / 2), 1024, maxTokens - 1024) };
      maxTokens = body.max_tokens = Math.max(maxTokens, body.thinking.budget_tokens + 1024);
      temperature = body.temperature = 1;
    } else if (!o._noTemperature) body.temperature = temperature;

    try {
      const res = await fetch(baseUrl(p) + "/messages", { method: "POST", headers: authHeaders(p), body: JSON.stringify(body), signal: ab.signal });
      if (!res.ok) throw await providerError(res, p);
      let text = "",
        reasoning = "",
        finish = "",
        usage = null;
      const blocks = new Map();
      const calls = new Map();
      const emit = (type, v) => {
        if (!v) return;
        if (type === "text") text += v;
        else reasoning += v;
        if (o.onEvent) o.onEvent({ type, delta: v });
      };
      await readSse(res, (j) => {
        if (!j || j.raw) return;
        if (j.type === "error" || j.error) throw new Error(String((j.error && j.error.message) || j.message || "Anthropic error"));
        if (j.type === "message_start" && j.message && j.message.usage) usage = j.message.usage;
        if (j.usage) usage = j.usage;
        if (j.type === "message_delta") {
          if (j.delta && j.delta.stop_reason) finish = j.delta.stop_reason;
          if (j.usage) usage = j.usage;
        }
        if (j.type === "content_block_start" && j.content_block) {
          const b = j.content_block;
          blocks.set(j.index == null ? blocks.size : j.index, { type: b.type, id: b.id, name: b.name, json: "" });
          if (b.type === "tool_use") calls.set(j.index == null ? calls.size : j.index, { id: b.id, name: b.name || "unknown_tool", args: "" });
        }
        if (j.type === "content_block_delta" && j.delta) {
          const d = j.delta;
          if (d.type === "text_delta") emit("text", d.text);
          else if (d.type === "thinking_delta") emit("reasoning", d.thinking);
          else if (d.type === "input_json_delta") {
            const idx = j.index == null ? 0 : j.index;
            const c = calls.get(idx) || { id: "", name: "", args: "" };
            c.args += d.partial_json || "";
            calls.set(idx, c);
            const b = blocks.get(idx) || { type: "tool_use" };
            b.json += d.partial_json || "";
            blocks.set(idx, b);
          }
        }
        // Non-streaming shape.
        if (Array.isArray(j.content)) {
          for (const b of j.content) {
            if (b.type === "text") emit("text", b.text);
            else if (b.type === "thinking") emit("reasoning", b.thinking);
            else if (b.type === "tool_use") calls.set(calls.size, { id: b.id, name: b.name, args: JSON.stringify(b.input || {}) });
          }
          if (j.stop_reason) finish = j.stop_reason;
          if (j.usage) usage = j.usage;
        }
      });
      return { text, reasoning, toolCalls: finishCalls(calls), finish, usage };
    } catch (e) {
      throw fetchError(e, p, ab.timedOut(), !!(o.signal && o.signal.aborted));
    } finally {
      ab.done();
    }
  }

  /* ---------------------------------------------------------------- Google */

  async function streamGoogle(o) {
    const p = o.provider,
      ab = makeAbort(o.signal);
    const streaming = o.stream !== false;
    const model = resolveModel(p, o).replace(/^models\//, "");
    const body = {
      contents: toGoogleMessages(o.messages),
      generationConfig: {
        ...(o._noTemperature ? {} : { temperature: clamp(num(o.temperature, S.cfg.temperature), 0, 2) }),
        maxOutputTokens: clamp(num(o.maxTokens, S.cfg.maxTokens), 256, 32000),
      },
    };
    if (o.system) body.systemInstruction = { parts: [{ text: String(o.system) }] };
    if (o.tools && o.tools.length) body.tools = [{ functionDeclarations: toolDefsGoogle(o.tools) }];
    if (S.cfg.nativeReasoning && !o._noThinking) {
      body.generationConfig.thinkingConfig = { includeThoughts: true, thinkingBudget: Math.min(8192, Math.floor(body.generationConfig.maxOutputTokens / 2)) };
    }
    // The JSON-only instruction lives in the prompt; some Gemini models reject
    // responseMimeType when thinking is enabled.

    const action = streaming ? ":streamGenerateContent?alt=sse" : ":generateContent";
    const url = withQuery(baseUrl(p) + "/models/" + encodeURIComponent(model) + action, p);
    try {
      const res = await fetch(url, { method: "POST", headers: authHeaders(p), body: JSON.stringify(body), signal: ab.signal });
      if (!res.ok) throw await providerError(res, p);
      let text = "",
        reasoning = "",
        finish = "",
        usage = null;
      const calls = new Map();
      const readParts = (parts) => {
        for (const part of parts || []) {
          if (part.thought) {
            reasoning += String(part.text || "");
            if (o.onEvent) o.onEvent({ type: "reasoning", delta: String(part.text || "") });
          } else if (part.text) {
            text += String(part.text);
            if (o.onEvent) o.onEvent({ type: "text", delta: String(part.text) });
          } else if (part.functionCall) {
            const i = calls.size;
            const sig = part.thoughtSignature || part.thought_signature || part.functionCall.thoughtSignature || part.functionCall.thought_signature || "";
            calls.set(i, {
              id: part.functionCall.id || uid("call"),
              name: part.functionCall.name || "unknown_tool",
              args: isObj(part.functionCall.args) ? part.functionCall.args : {},
              ...(sig ? { thoughtSignature: sig } : {}),
            });
          }
        }
      };
      await readSse(res, (j) => {
        if (!j || j.raw) return;
        if (j.error) throw new Error(String(j.error.message || j.error));
        if (j.usageMetadata)
          usage = {
            promptTokens: j.usageMetadata.promptTokenCount || 0,
            completionTokens: j.usageMetadata.candidatesTokenCount || 0,
            totalTokens: j.usageMetadata.totalTokenCount || 0,
          };
        if (j.promptFeedback && j.promptFeedback.blockReason) throw new Error("Google blocked the prompt: " + j.promptFeedback.blockReason);
        const c = j.candidates && j.candidates[0];
        if (!c) return;
        readParts(c.content && c.content.parts);
        if (c.finishReason) finish = c.finishReason;
      });
      return { text, reasoning, toolCalls: finishCalls(calls), finish, usage };
    } catch (e) {
      throw fetchError(e, p, ab.timedOut(), !!(o.signal && o.signal.aborted));
    } finally {
      ab.done();
    }
  }

  function streamChatOnce(o) {
    const p = o.provider;
    if (!p) return Promise.reject(new Error("No provider selected."));
    if (!p.base) return Promise.reject(new Error("Set a base URL for " + p.name + " in Settings."));
    if (!resolveModel(p, o)) return Promise.reject(new Error("Pick a model in Settings."));
    if (p.type === "anthropic") return streamAnthropic(o);
    if (p.type === "google") return streamGoogle(o);
    return streamOpenAI(o);
  }

  async function streamChat(o) {
    const p = o.provider;
    if (!p) throw new Error("No provider selected.");
    if (!p.base) throw new Error("Set a base URL for " + p.name + " in Settings.");
    const model = resolveModel(p, o);
    if (!model) throw new Error("Pick a model in Settings.");
    const opts = { ...o, model };
    if (opts.tools && modelCapability(p, model).tools === false) opts.tools = [];
    let emitted = false;
    const emit = opts.onEvent;
    opts.onEvent = (ev) => {
      emitted = true;
      if (emit) emit(ev);
    };
    for (let attempt = 0; ; attempt++) {
      try {
        return await streamChatOnce(opts);
      } catch (e) {
        const msg = String((e && e.message) || e);
        if (!emitted && S.cfg.nativeReasoning && !opts._noThinking && /thinking|thought_signature|thoughtSignature/i.test(msg) && (p.type === "google" || p.type === "anthropic")) {
          opts._noThinking = true;
          continue;
        }
        if (!emitted && opts.tools && opts.tools.length && !opts._noTools && /tool|function.?call|tool_choice/i.test(msg)) {
          opts._noTools = true;
          opts.tools = [];
          continue;
        }
        if (!emitted && opts.stream !== false && /stream|text\/event-stream/i.test(msg)) {
          opts.stream = false;
          continue;
        }
        if (!emitted && !opts._noTemperature && /temperature/i.test(msg)) {
          opts._noTemperature = true;
          continue;
        }
        if (!emitted && /max[_ ]?(tokens|completion|output)|context.*(length|limit|window)|too (large|long)|request.*too large/i.test(msg)) {
          const cur = clamp(num(opts.maxTokens, S.cfg.maxTokens), 256, 32000);
          if (cur > 512) {
            opts.maxTokens = Math.max(512, Math.floor(cur / 2));
            continue;
          }
        }
        if (emitted || attempt >= 2 || !isRetryableError(e) || (o.signal && o.signal.aborted)) throw e;
        const wait = e.retryAfterMs ? clamp(e.retryAfterMs, 250, 30000) : Math.min(4000, 600 * Math.pow(2, attempt) + Math.random() * 250);
        await sleepAbort(wait, o.signal);
      }
    }
  }

  function complete(o) {
    return streamChat({ ...o, stream: false });
  }

  /* ------------------------------------------------------------ model list */

  async function fetchModels(p) {
    const ab = makeAbort(null);
    const h = authHeaders(p);
    try {
      let url, key;
      if (p.type === "google") {
        url = withQuery(baseUrl(p) + "/models?pageSize=200", p);
      } else if (p.type === "anthropic") {
        url = baseUrl(p) + "/models?limit=100";
      } else {
        url = baseUrl(p) + "/models";
      }
      if (!p.base) throw new Error("Set a base URL first.");
      const res = await fetch(url, { headers: h, signal: ab.signal });
      if (!res.ok) throw await providerError(res, p);
      const j = await res.json().catch(() => ({}));
      let ids = [];
      const meta = {};
      const putMeta = (id, item) => {
        if (!id || !isObj(item)) return;
        const arch = isObj(item.architecture) ? item.architecture : isObj(item.capabilities) ? item.capabilities : item;
        const inputs = arch.input_modalities || arch.inputModalities || item.input_modalities || [];
        const outputs = arch.output_modalities || arch.outputModalities || item.output_modalities || [];
        const m = {};
        if (Array.isArray(inputs) && inputs.length) m.vision = inputs.includes("image");
        if (typeof arch.tools === "boolean") m.tools = arch.tools;
        else if (typeof item.supports_tools === "boolean") m.tools = item.supports_tools;
        else if (typeof item.supportsTools === "boolean") m.tools = item.supportsTools;
        if (Array.isArray(outputs) && outputs.length) m.text = outputs.includes("text");
        const ctxLen = item.context_length || item.inputTokenLimit || item.max_model_len;
        if (ctxLen) m.contextTokens = Number(ctxLen) || undefined;
        if (Object.keys(m).length) meta[String(id)] = m;
      };
      if (Array.isArray(j.data)) {
        ids = j.data.map((x) => {
          const id = typeof x === "string" ? x : x && x.id;
          if (id && isObj(x)) putMeta(String(id), x);
          return id;
        }).filter(Boolean);
      } else if (Array.isArray(j.models)) {
        ids = j.models
          .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes("generateContent"))
          .map((m) => {
            const id = String(m.name || "").replace(/^models\//, "");
            if (id) putMeta(id, m);
            return id;
          })
          .filter(Boolean);
      }
      ids = [...new Set(ids.map(String))].filter((id) => isChatModel(id) && meta[id]?.text !== false).sort((a, b) => a.localeCompare(b));
      p.models = ids;
      p.modelMeta = meta;
      saveConfigSoon();
      return ids;
    } catch (e) {
      throw fetchError(e, p, ab.timedOut(), false);
    } finally {
      ab.done();
    }
  }

  async function testProvider(p) {
    if (!p.key && p.type !== "google" && !/^https?:\/\/(localhost|127\.0\.0\.1)/i.test(p.base)) {
      throw new Error("Add an API key first. This mod does not ship a key.");
    }
    const ids = await fetchModels(p);
    return ids.length ? ids.length + " model(s) available." : "Connected, but the model list was empty. You can still type a model id.";
  }
