  /* ==========================================================================
   * MCP — minimal client-side Model Context Protocol over Streamable HTTP.
   * The game is a browser, so only servers that allow CORS can be reached.
   * Nothing here calls home; servers are added by the player in Settings.
   * ========================================================================*/

  const MCP_VERSION = "2025-03-26";
  const NO_TOOLS = "__none__";

  function mcpState(server) {
    let st = S.mcp.get(server.id);
    if (!st) {
      st = { status: "idle", tools: [], error: "", sessionId: "", protocolVersion: "" };
      S.mcp.set(server.id, st);
    }
    return st;
  }

  function mcpError(e, server) {
    const msg = String((e && e.message) || e);
    if (e instanceof TypeError) {
      return new Error(
        "Could not reach MCP server " + server.name + ". It must allow browser requests from " + host() +
          " (CORS), including the Mcp-Session-Id and MCP-Protocol-Version headers. " + msg,
      );
    }
    return new Error(msg);
  }

  function mcpHeaders(server, st, notify) {
    const h = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (server.token) h.Authorization = "Bearer " + server.token;
    if (isObj(server.headers)) {
      for (const [k, v] of Object.entries(server.headers)) if (k && typeof v === "string") h[k] = v;
    }
    if (st.sessionId) h["Mcp-Session-Id"] = st.sessionId;
    if (st.protocolVersion && !notify) h["MCP-Protocol-Version"] = st.protocolVersion;
    return h;
  }

  async function mcpRpc(server, method, params, notify) {
    const st = mcpState(server);
    const id = notify ? null : uid("rpc");
    const payload = { jsonrpc: "2.0", method, params: params || {} };
    if (!notify) payload.id = id;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    try {
      const res = await fetch(String(server.url || ""), {
        method: "POST",
        headers: mcpHeaders(server, st, notify),
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });
      const sid = res.headers && res.headers.get && res.headers.get("mcp-session-id");
      if (sid) st.sessionId = sid;
      if (!res.ok) {
        let body = "";
        try {
          body = (await res.text()).replace(/\s+/g, " ").slice(0, 240);
        } catch {}
        throw new Error("HTTP " + res.status + " from MCP server" + (body ? ": " + body : ""));
      }
      if (res.status === 202 || !res.body) return null;
      let result = null;
      const ct = String((res.headers && res.headers.get && res.headers.get("content-type")) || "");
      if (/application\/json/i.test(ct)) {
        const j = await res.json().catch(() => null);
        if (j && j.id === id) result = j;
      } else {
        await readSse(res, (j) => {
          if (j && j.id === id && !result) {
            result = j;
            return true;
          }
        });
      }
      if (!result) {
        if (notify) return null;
        throw new Error("No JSON-RPC answer for " + method + ". Check the MCP server's response.");
      }
      if (result.error) throw new Error(String((result.error.message || result.error) || "MCP error"));
      return result.result;
    } catch (e) {
      throw mcpError(e, server);
    } finally {
      clearTimeout(timer);
    }
  }

  async function mcpConnect(server) {
    const st = mcpState(server);
    if (!server.url || !/^https?:\/\//i.test(server.url)) throw new Error("MCP URL must start with http:// or https://.");
    st.status = "connecting";
    st.error = "";
    try {
      const init = await mcpRpc(server, "initialize", {
        protocolVersion: MCP_VERSION,
        capabilities: {},
        clientInfo: { name: "AI Mod Maker+", version: VERSION },
      });
      st.protocolVersion = (init && init.protocolVersion) || MCP_VERSION;
      await mcpRpc(server, "notifications/initialized", {}, true);
      await mcpLoadTools(server);
      st.status = "ready";
      st.error = "";
      return st.tools;
    } catch (e) {
      st.status = "error";
      st.error = String((e && e.message) || e);
      st.tools = [];
      throw e;
    }
  }

  async function mcpLoadTools(server) {
    const st = mcpState(server);
    let cursor = null,
      all = [],
      pages = 0;
    const seen = new Set();
    do {
      const r = await mcpRpc(server, "tools/list", cursor ? { cursor } : {});
      if (r && Array.isArray(r.tools)) all.push(...r.tools);
      cursor = r && r.nextCursor;
      pages++;
      if (cursor && seen.has(cursor)) break;
      if (cursor) seen.add(cursor);
    } while (cursor && pages < 50);
    st.tools = all.filter((t) => t && t.name);
    server.toolsCache = st.tools.map((t) => ({ name: t.name, description: String(t.description || "").slice(0, 200) }));
    saveConfigSoon();
    return st.tools;
  }

  async function mcpCall(server, name, args) {
    const r = await mcpRpc(server, "tools/call", { name, arguments: isObj(args) ? args : {} });
    const parts = [];
    if (r && r.structuredContent !== undefined) parts.push(JSON.stringify(r.structuredContent).slice(0, 8000));
    for (const c of (r && r.content) || []) {
      if (!c) continue;
      if (c.type === "text") parts.push(String(c.text || ""));
      else if (c.type === "image") parts.push("[image returned by tool: " + String(c.mimeType || "image") + "]");
      else parts.push(JSON.stringify(c).slice(0, 2000));
    }
    return {
      content: parts.join("\n").slice(0, MAX_TOOL_RESULT) || JSON.stringify(r || {}).slice(0, MAX_TOOL_RESULT),
      isError: !!(r && r.isError),
    };
  }

  function mcpDisconnect(server) {
    S.mcp.set(server.id, { status: "idle", tools: [], error: "", sessionId: "", protocolVersion: "" });
  }

  const slug = (s) => String(s || "").replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 26) || "x";

  /* Merge local tools and connected MCP tools into one model-facing list. */
  function allToolDefs() {
    const defs = [];
    const map = {};
    const add = (name, def, meta) => {
      let safe = name;
      let i = 2;
      while (map[safe]) safe = name.slice(0, 58) + "_" + i++;
      map[safe] = meta;
      defs.push({ ...def, name: safe });
    };

    if (S.cfg.localTools && Array.isArray(LOCAL_TOOLS)) {
      for (const t of LOCAL_TOOLS) {
        add(t.name, { description: t.description, parameters: t.parameters }, { kind: "local", localName: t.name, label: t.name, parameters: t.parameters });
      }
    }
    for (const server of S.cfg.mcpServers) {
      if (!server.enabled) continue;
      const st = mcpState(server);
      if (st.status !== "ready") continue;
      for (const tool of st.tools) {
        if (server.allowedTools.includes(NO_TOOLS)) continue;
        if (server.allowedTools.length && !server.allowedTools.includes(tool.name)) continue;
        const safeBase = "mcp__" + slug(server.id) + "__" + slug(tool.name);
        add(safeBase, {
          description: "[" + server.name + "] " + String(tool.description || tool.name).replace(/\s+/g, " ").slice(0, 700),
          parameters: tool.inputSchema || tool.parameters || { type: "object", properties: {} },
        }, { kind: "mcp", serverId: server.id, realName: tool.name, label: server.name + " · " + tool.name, parameters: tool.inputSchema || tool.parameters || { type: "object", properties: {} } });
      }
    }
    S.toolMap = map;
    return defs;
  }

  async function mcpConnectEnabled() {
    const jobs = S.cfg.mcpServers
      .filter((s) => s.enabled && mcpState(s).status !== "ready" && mcpState(s).status !== "connecting")
      .map((s) => mcpConnect(s).then(
        () => null,
        (e) => String((e && e.message) || e),
      ));
    const errs = (await Promise.all(jobs)).filter(Boolean);
    if (errs.length) setStatus("MCP: " + errs[0].slice(0, 120));
    return errs;
  }

  function mcpStatusText(server) {
    const st = mcpState(server);
    if (!server.enabled) return "Off";
    if (st.status === "ready") return st.tools.length + " tool" + (st.tools.length === 1 ? "" : "s");
    if (st.status === "connecting") return "Connecting…";
    if (st.status === "error") return "Error: " + String(st.error || "").slice(0, 50);
    return "Not connected";
  }
