  /* ==========================================================================
   * UI — settings, model picker, chat list, MCP editor, dialogs and events.
   * ========================================================================*/

  function themeVarsInline() {
    const key = IG_THEMES[S.cfg.theme] ? S.cfg.theme : "dark";
    const t = IG_THEMES[key];
    return IG_VARS.map((v, i) => "--" + v + ":" + t[i + 1]).join(";") + ";" +
      ["bg:" + t[1], "panel:" + t[10], "line:" + t[5], "tx:" + t[2], "mu:" + t[3], "acc:" + t[8], "ok:" + t[12], "warn:" + t[13], "err:#ff7183", "code:" + t[9], "soft:" + t[14]]
        .map((x) => "--a-" + x)
        .join(";");
  }

  function showModal({ title, body, buttons }) {
    return new Promise((resolve) => {
      // Only one dialog at a time. A second question (e.g. a tool call while
      // a confirm is open) must settle the first promise, not orphan it.
      if (S.modal && S.modal.wrap && S.modal.wrap.isConnected) S.modal.finish(null);
      const sc = gameScreen();
      const wrap = document.createElement("div");
      wrap.className = "aipp-modal";
      wrap.style.cssText = themeVarsInline();
      const box = document.createElement("div");
      box.className = "aipp-modalbox";
      box.innerHTML =
        "<h3>" + esc(title) + "</h3>" + (body || "") +
        '<div class="aipp-act">' + buttons.map((b, i) => '<button type="button" class="aipp-btn' + (b.primary ? " primary" : "") + '" data-aipp-modal="' + i + '">' + esc(b.label) + "</button>").join("") + "</div>";
      wrap.appendChild(box);
      sc.appendChild(wrap);
      const finish = (v) => {
        document.removeEventListener("keydown", onKey, true);
        wrap.remove();
        if (S.modal && S.modal.wrap === wrap) S.modal = null;
        resolve(v);
      };
      const onKey = (ev) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          finish(null);
        }
      };
      document.addEventListener("keydown", onKey, true);
      qsa("[data-aipp-modal]", box).forEach((b) => {
        b.onclick = () => finish(buttons[+b.dataset.aippModal].value);
      });
      wrap.onclick = (ev) => {
        if (ev.target === wrap) finish(null);
      };
      S.modal = { wrap, finish };
      const firstBtn = box.querySelector("[data-aipp-modal]");
      if (firstBtn) {
        try {
          firstBtn.focus();
        } catch {}
      }
    });
  }

  function confirmModal(title, body) {
    return showModal({ title, body, buttons: [{ label: "Cancel", value: false }, { label: "Confirm", value: true, primary: true }] });
  }

  async function approveTool(server, name, args) {
    if (S.cfg.autoApproveTools || server.autoApprove) return true;
    if (((server && server.approvedTools) || []).includes(name)) return true;
    const body =
      "<p><b>" + esc(server.name) + "</b> wants to run <b>" + esc(name) + "</b>. It can read or change things on that server.</p>" +
      "<pre>" + esc(JSON.stringify(args || {}, null, 2).slice(0, 1400)) + "</pre>";
    const choice = await showModal({
      title: "Tool call",
      body,
      buttons: [
        { label: "Skip", value: "no" },
        { label: "Run once", value: "once", primary: true },
        { label: "Always allow", value: "always" },
      ],
    });
    if (choice === "always") {
      server.approvedTools = [...new Set(((server && server.approvedTools) || []).concat([name]))];
      await saveConfig();
      toast("Tool allowed", "Always allow on for " + name + ".");
    }
    return choice === "once" || choice === "always";
  }

  function pickFile(accept, onFile) {
    const f = document.createElement("input");
    f.type = "file";
    f.accept = accept || "";
    f.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;width:1px;height:1px";
    f.onchange = async () => {
      const file = f.files && f.files[0];
      f.remove();
      if (file) {
        try {
          await onFile(file);
        } catch (e) {
          toast("File", String((e && e.message) || e));
        }
      }
    };
    document.body.appendChild(f);
    f.click();
  }

  async function readAttachment(file, kind) {
    if (kind === "img") {
      if (!/^image\//.test(file.type)) throw new Error("That is not an image.");
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(bmp.width * k));
      c.height = Math.max(1, Math.round(bmp.height * k));
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      return { k: "img", name: file.name, data: c.toDataURL("image/jpeg", 0.82) };
    }
    if (file.size > 100 * 1024) throw new Error("Text files must be under 100 KB.");
    const text = await file.text();
    if (text.indexOf("\u0000") >= 0) throw new Error("That does not look like a text file.");
    return { k: "file", name: file.name, text };
  }

  /* --------------------------------------------------------------- settings */

  function presetOptions(selected) {
    const list = [...PROMPT_PRESETS, ...(S.cfg.customPrompts || [])];
    return list
      .map((p) => '<option value="' + esc(p.id) + '"' + (p.id === selected ? " selected" : "") + ">" + esc(p.name || p.id) + "</option>")
      .join("") + (selected === "custom" ? '<option value="custom" selected>Custom</option>' : "");
  }

  function renderSettings() {
    unmountComposer();
    S.view = "settings";
    applyTheme();
    setHead("AI SETTINGS");
    const tabs = [
      ["provider", "Provider"],
      ["prompt", "Prompt"],
      ["mode", "Mode"],
      ["tools", "Tools"],
      ["data", "Data"],
    ];
    const tab = S.ui.tab || "provider";
    let panel = "";
    if (tab === "provider") panel = providerPanel();
    else if (tab === "prompt") panel = promptPanel();
    else if (tab === "mode") panel = modePanel();
    else if (tab === "tools") panel = toolsPanel();
    else panel = dataPanel();
    const list = gameList();
    if (!list) return;
    list.innerHTML =
      '<div class="aipp-tabs">' + tabs.map(([id, name]) => '<button type="button" class="aipp-tab' + (id === tab ? " on" : "") + '" data-aipp-act="tab" data-tab="' + id + '">' + name + "</button>").join("") + "</div>" +
      panel + '<div style="height:24px"></div>';
    openScreen();
    mountToast();
    list.scrollTop = 0;
    if (tab === "data") {
      storageInfo().then((info) => {
        const el = $("aippStorage");
        if (el) el.textContent = info.engine + " · " + fmtBytes(info.used) + " used" + (info.quota ? " of " + fmtBytes(info.quota) : "");
      });
    }
  }

  function settingsProvider() {
    return providerById(S.cfg.providerId) || providerById("custom");
  }

  function providerPanel() {
    const p = settingsProvider();
    const opts = Object.entries(S.cfg.providers).map(([id, x]) => {
      const label = providerLabel(x) + (x.custom ? " · custom profile" : "");
      return '<option value="' + esc(id) + '"' + (id === S.cfg.providerId ? " selected" : "") + ">" + esc(label) + "</option>";
    }).join("");
    const presetOpts = Object.entries(PROVIDER_PRESETS).map(([id, x]) => '<option value="' + esc(id) + '"' + (S.ui.newPreset === id ? " selected" : "") + ">" + esc(x.name) + "</option>").join("");
    const datalist = [...new Set(p.models || [])].filter(isChatModel).map((m) => "<option value=\"" + esc(m) + "\"></option>").join("");
    const out = [
      '<div class="aipp-card">',
      '<label class="aipp-field"><span>Provider profile</span><select class="aipp-select" data-aipp-change="provider">' + opts + "</select></label>",
      '<p class="aipp-hint">' + esc(p.note || "Bring your own key; it stays in this browser.") + " " + esc(p.type) + "</p>",
    ];
    out.push('<div class="aipp-act"><button type="button" class="aipp-btn" data-aipp-act="rename-provider">Rename</button>' +
      '<button type="button" class="aipp-btn danger" data-aipp-act="remove-provider">Remove</button></div>');
    out.push(
      "<details class=\"aipp-detail\"><summary>Add another provider profile</summary><div class=\"aipp-detail-body\">" +
      '<label class="aipp-field"><span>Start from</span><select class="aipp-select" data-aipp-change="newPreset">' + presetOpts + "</select></label>" +
      '<div class="aipp-act"><button type="button" class="aipp-btn primary" data-aipp-act="add-provider">Add provider</button></div>' +
      '<p class="aipp-hint">Each profile has its own key, model and endpoint.</p>' +
      "</div></details>",
    );
    out.push('<label class="aipp-field"><span>Base URL</span><input class="aipp-input" data-aipp-field="base" value="' + esc(p.base) + '" spellcheck="false" autocomplete="off"></label>');
    out.push('<label class="aipp-field"><span>API key <span style="opacity:.7">(stored locally, never shown again)</span></span>' +
      '<input class="aipp-input" data-aipp-field="key" type="password" value="' + esc(p.key) + '" autocomplete="off" spellcheck="false"></label>');
    out.push('<label class="aipp-field"><span>Model</span><input class="aipp-input" data-aipp-field="model" list="aippModels" value="' + esc(p.model) + '" spellcheck="false" autocomplete="off"></label>');
    out.push('<datalist id="aippModels">' + datalist + "</datalist>");
    out.push('<div class="aipp-act"><button type="button" class="aipp-btn" data-aipp-act="models">Browse models</button></div>');
    out.push('<p class="aipp-hint">No model list is bundled. Add the key, press <b>Fetch models</b>, then pick one.</p>');
    out.push('<div class="aipp-act"><button type="button" class="aipp-btn" data-aipp-act="fetch-models">Fetch models</button><button type="button" class="aipp-btn" data-aipp-act="test-provider">Test connection</button></div>');
    out.push("<details class=\"aipp-detail\"><summary>Advanced headers (JSON)</summary><div class=\"aipp-detail-body\">" +
      '<textarea class="aipp-area" data-aipp-field="headers" spellcheck="false">' + esc(JSON.stringify(p.headers || {}, null, 2)) + "</textarea>" +
      '<p class="aipp-hint">Extra headers for this provider or MCP-style gateway. Saved locally.</p></div></details>');
    out.push('<p class="aipp-hint">Keys are stored in IndexedDB, not encrypted. Use a key you can revoke.</p>');
    out.push("</div>");
    return out.join("");
  }

  function promptPanel() {
    const selected = S.cfg.systemPromptPreset || "balanced";
    const text = (S.cfg.systemPrompt || "").trim() || presetById(selected).text;
    return [
      '<div class="aipp-card">',
      '<label class="aipp-field"><span>Preset</span><select class="aipp-select" data-aipp-change="preset">' + presetOptions(selected) + "</select></label>",
      '<label class="aipp-field"><span>System prompt</span><textarea class="aipp-area" style="min-height:220px" data-aipp-field="systemPrompt" spellcheck="false">' + esc(text) + "</textarea></label>",
      '<label class="aipp-check"><input type="checkbox" data-aipp-toggle="appendApi"' + (S.cfg.appendApi ? " checked" : "") + "><span>Include the verified game API cheat sheet</span></label>",
      '<div class="aipp-act"><button type="button" class="aipp-btn" data-aipp-act="reset-prompt">Reset to preset</button><button type="button" class="aipp-btn" data-aipp-act="save-prompt">Save as preset</button></div>',
      '<p class="aipp-hint">Variables: {{API}}, {{PLAN}}, {{TOOLS}}, {{DATE}}. The plan and tool sections are added automatically. Editing the text switches to Custom.</p>',
      "</div>",
      '<div class="aipp-card"><b>Tips</b><p>Tell the model which globals it may use. Insist on one complete file, typeof guards, and clamped stats. The stock prompt is available as Balanced.</p></div>',
    ].join("");
  }

  function modePanel() {
    const mode = activeMode();
    return [
      '<div class="aipp-card">',
      "<b>Reasoning depth</b>",
      '<div class="aipp-seg">' + ["fast", "plan", "deep"].map((m) => '<button type="button" class="aipp-btn' + (m === mode ? " primary" : "") + '" data-aipp-act="set-mode" data-mode="' + m + '">' + esc(MODE_INFO[m].name) + "</button>").join("") + "</div>",
      '<p class="aipp-hint">' + esc(MODE_INFO[mode].hint) + "</p>",
      '<label class="aipp-field"><span>Temperature: <b id="aippTempVal">' + num(S.cfg.temperature, 0.4) + "</b></span>",
      '<input type="range" min="0" max="1" step="0.05" value="' + num(S.cfg.temperature, 0.4) + '" data-aipp-range="temperature"></label>',
      '<label class="aipp-field"><span>Max tokens</span><input class="aipp-input" type="number" min="256" max="32000" value="' + num(S.cfg.maxTokens, 8192) + '" data-aipp-field="maxTokens"></label>',
      '<label class="aipp-field"><span>History turns sent to the model</span><input class="aipp-input" type="number" min="0" max="30" value="' + num(S.cfg.historyTurns, 10) + '" data-aipp-field="historyTurns"></label>',
      '<label class="aipp-field"><span>Context budget (estimated tokens)</span><input class="aipp-input" type="number" min="4000" max="200000" step="1000" value="' + num(S.cfg.contextTokens, 32000) + '" data-aipp-field="contextTokens"></label>',
      '<p class="aipp-hint">Current chat context is about ' + estimateTokens(JSON.stringify(buildHistorySafe())) + ' tokens.</p>',
      '<label class="aipp-check"><input type="checkbox" data-aipp-toggle="stream"' + (S.cfg.stream ? " checked" : "") + "><span>Stream replies as they are written</span></label>",
      '<label class="aipp-check"><input type="checkbox" data-aipp-toggle="nativeReasoning"' + (S.cfg.nativeReasoning ? " checked" : "") + "><span>Ask the provider for native reasoning/thinking (if supported)</span></label>",
      '<label class="aipp-field"><span>Reasoning effort (OpenRouter-style)</span><select class="aipp-select" data-aipp-change="effort">' +
      ["low", "medium", "high"].map((e) => '<option value="' + e + '"' + (S.cfg.reasoningEffort === e ? " selected" : "") + ">" + e + "</option>").join("") + "</select></label>",
      "</div>",
    ].join("");
  }

  function toolsPanel() {
    const servers = S.cfg.mcpServers;
    const list = servers.length
      ? servers
          .map((s) => {
            const st = mcpState(s);
            return [
              '<div class="aipp-card">',
              '<div class="aipp-listrow" data-aipp-act="edit-mcp" data-id="' + esc(s.id) + '" style="padding:0 0 8px;border:0">',
              '<div class="t"><b>' + esc(s.name) + "</b><small>" + esc(mcpStatusText(s)) + "</small></div>",
              "</div>",
              '<label class="aipp-check"><input type="checkbox" data-aipp-toggle="serverEnabled" data-id="' + esc(s.id) + '"' + (s.enabled ? " checked" : "") + "><span>Enabled</span></label>",
              '<div class="aipp-act"><button type="button" class="aipp-btn" data-aipp-act="connect-mcp" data-id="' + esc(s.id) + '">Connect</button>' +
              '<button type="button" class="aipp-btn" data-aipp-act="edit-mcp" data-id="' + esc(s.id) + '">Edit</button>' +
              '<button type="button" class="aipp-btn danger" data-aipp-act="delete-mcp" data-id="' + esc(s.id) + '">Remove</button></div>',
              st.error ? '<p class="aipp-hint" style="color:var(--a-err)">' + esc(st.error.slice(0, 180)) + "</p>" : "",
              "</div>",
            ].join("");
          })
          .join("")
      : '<div class="aipp-card"><p>No MCP servers yet. Add one to give the model extra tools.</p></div>';
    return [
      '<div class="aipp-card">',
      '<label class="aipp-check"><input type="checkbox" data-aipp-toggle="localTools"' + (S.cfg.localTools ? " checked" : "") + "><span>Enable built-in tools (game API, code check, installed mods, Live Code files)</span></label>",
      '<label class="aipp-check"><input type="checkbox" data-aipp-toggle="autoApproveTools"' + (S.cfg.autoApproveTools ? " checked" : "") + "><span>Auto-approve MCP and Live Code tool calls</span></label>",
      '<p class="aipp-hint">Built-in tools run only on this device. MCP tools run on the server you add, with its own permissions.</p>',
      "</div>",
      list,
      '<div class="aipp-card"><button type="button" class="aipp-btn primary" data-aipp-act="add-mcp">+ Add MCP server</button>' +
      '<p class="aipp-hint">Streamable HTTP only. The server must allow browser requests from ' + esc(host()) + " and expose the Mcp-Session-Id / MCP-Protocol-Version headers.</p></div>",
    ].join("");
  }

  function dataPanel() {
    return [
      '<div class="aipp-card"><b>Export</b>',
      '<div class="aipp-act"><button type="button" class="aipp-btn" data-aipp-act="export-chats">Export chats</button>' +
      '<button type="button" class="aipp-btn" data-aipp-act="export-config">Export settings (no keys)</button></div>',
      '<p class="aipp-hint">Chat exports include messages, images/files, tool logs and checkpoints. Keys are stripped unless you choose the explicit option.</p>' +
      '<label class="aipp-check"><input type="checkbox" data-aipp-toggle="rememberKeys"' + (S.cfg.rememberKeys ? " checked" : "") + '><span>Remember API keys on this device (stored unencrypted in IndexedDB)</span></label></div>',
      '<div class="aipp-card"><b>Import</b><div class="aipp-act"><button type="button" class="aipp-btn" data-aipp-act="import">Pick an export .json</button>' +
      '<button type="button" class="aipp-btn" data-aipp-act="legacy-import">Import old Make a mod chat</button></div></div>',
      '<div class="aipp-card"><b>Clean up</b><div class="aipp-act">' +
      '<button type="button" class="aipp-btn" data-aipp-act="clear-chats">Delete all chats</button>' +
      '<button type="button" class="aipp-btn danger" data-aipp-act="clear-keys">Erase keys</button>' +
      '<button type="button" class="aipp-btn danger" data-aipp-act="wipe">Erase everything</button></div>' +
      '<p class="aipp-hint">Storage: <span id="aippStorage">checking…</span></p></div>',
      '<div class="aipp-card"><b>Theme</b><select class="aipp-select" data-aipp-change="theme">' +
      Object.entries(IG_THEMES).map(([k, v]) => '<option value="' + k + '"' + (themeName() === k ? " selected" : "") + ">" + esc(v[0]) + "</option>").join("") +
      "</select></div>",
      '<div class="aipp-card"><p>AI Mod Maker+ v' + VERSION + ". Unofficial add-on. It does not modify the Workshop.</p></div>",
    ].join("");
  }

  /* ------------------------------------------------------------ model picker */

  function renderModels() {
    unmountComposer();
    S.view = "models";
    applyTheme();
    setHead("PICK A MODEL");
    const p = settingsProvider();
    const filter = String(S.ui.modelFilter || "").toLowerCase();
    const match = (m) => !filter || String(m).toLowerCase().includes(filter);
    const stockL = []; // stock models removed: the game disabled its maker; BYOK only
    const stockU = []; // UnoRouter stock is disabled by its owner (key rejected); LiteRouter stock remains.
    const stockCount = stockL.length + stockU.length;
    const own = (p.models || []).filter((m) => match(m) && isChatModel(m));
    const row = (m, badge) =>
      '<div class="aipp-listrow" data-aipp-act="model-pick" data-model="' + esc(m) + '"><div class="t"><b>' + esc(m) + "</b><small>" + esc(badge) + "</small></div></div>";
    const profiles = Object.entries(S.cfg.providers).map(([id, x]) => '<option value="' + esc(id) + '"' + (id === S.cfg.providerId ? " selected" : "") + ">" + esc(providerLabel(x)) + "</option>").join("");
    const list = gameList();
    if (!list) return;
    list.innerHTML = [
      '<div class="aipp-card"><b>Provider</b><select class="aipp-select" data-aipp-change="provider">' + profiles + "</select>" +
      '<p class="aipp-hint">' + esc(providerLabel(p)) + " · " + esc(p.type) + ". Only this provider's own models are listed. No models are bundled — fetch or type one.</p></div>",
      '<div class="aipp-card">',
      '<label class="aipp-field"><span>Filter</span><input class="aipp-input" data-aipp-change="modelFilter" value="' + esc(S.ui.modelFilter || "") + '" placeholder="model name"></label>',
      '<label class="aipp-field"><span>Custom model id</span><input class="aipp-input" data-aipp-field="customModel" value="' + esc(activeModel()) + '" spellcheck="false"></label>',
      '<div class="aipp-act"><button type="button" class="aipp-btn primary" data-aipp-act="apply-model">Use this model</button>' +
      '<button type="button" class="aipp-btn" data-aipp-act="fetch-models">Fetch from provider</button></div>',
      "</div>",
      stockL.length
        ? '<div class="aipp-card"><b>LiteRouter <span class="ibadge">default · built-in</span></b><p>The stock LiteRouter list. The <b>l:</b> prefix is stripped before the request.</p></div>' + stockL.map((m) => row(m, "LiteRouter · built-in key")).join("")
        : "",
      stockU.length
        ? '<div class="aipp-card"><b>UnoRouter <span class="ibadge">built-in</span></b><p>The stock UnoRouter list, still available.</p></div>' + stockU.map((m) => row(m, "UnoRouter · built-in key")).join("")
        : "",
      own.length
        ? '<div class="aipp-card"><b>' + esc(providerLabel(p)) + ' models</b></div>' + own.map((m) => row(m, "cached from this provider")).join("")
        : "",
      (stockCount || own.length) ? "" : '<div class="aipp-card"><p>No models here. Type one above or fetch the list.</p></div>',
      '<div style="height:24px"></div>',
    ].join("");
    openScreen();
    mountToast();
    list.scrollTop = 0;
  }

  async function applyModel(model) {
    model = String(model || "").trim();
    if (!model) return toast("Model", "Type a model id first.");
    const p = settingsProvider();
    p.model = model;
    S.cfg.model = model;
    if (S.chat) S.chat.model = model;
    await saveConfig();
    if (S.chat) await saveChat(S.chat);
    S.view = "chat";
    renderChat();
    toast("Model", "Using " + model);
  }

  /* ---------------------------------------------------------------- chats */

  function renderChats() {
    unmountComposer();
    S.view = "chats";
    applyTheme();
    setHead("YOUR CHATS");
    const filter = String(S.ui.chatFilter || "").toLowerCase();
    const list = gameList();
    if (!list) return;
    const chats = S.chats.filter((c) => !filter || String(c.title || "").toLowerCase().includes(filter) || (c.messages || []).some((m) => String(m.content || "").toLowerCase().includes(filter) || String(m.code || "").toLowerCase().includes(filter)));
    list.innerHTML = [
      '<div class="aipp-card"><label class="aipp-field"><span>Filter</span><input class="aipp-input" data-aipp-change="chatFilter" value="' + esc(S.ui.chatFilter || "") + '" placeholder="chat title"></label>' +
      '<button type="button" class="aipp-btn primary" data-aipp-act="newchat">+ New chat</button></div>',
      chats.length
        ? chats.map((c) => [
            '<div class="aipp-listrow">',
            '<div class="t" data-aipp-act="open-chat" data-id="' + esc(c.id) + '"><b>' + esc(c.title || "New mod") + "</b><small>" +
            esc((c.messages || []).length + " messages · " + (c.model || "no model") + " · " + fmtWhen(c.updatedAt)) + "</small></div>",
            '<button type="button" class="aipp-btn" data-aipp-act="rename-chat" data-id="' + esc(c.id) + '">Rename</button>' +
            '<button type="button" class="aipp-btn danger" data-aipp-act="del-chat" data-id="' + esc(c.id) + '">×</button>',
            "</div>",
          ].join("")).join("")
        : '<div class="aipp-card"><p>No chats yet.</p></div>',
      '<div style="height:24px"></div>',
    ].join("");
    openScreen();
    mountToast();
    list.scrollTop = 0;
  }

  /* ------------------------------------------------------------- MCP editor */

  function renderMcpEdit() {
    unmountComposer();
    S.view = "mcp";
    applyTheme();
    setHead("MCP SERVER");
    const e = S.ui.mcpEdit || { id: "", name: "", url: "", token: "", headersText: "{}", autoApprove: false, enabled: true };
    const server = e.id ? S.cfg.mcpServers.find((s) => s.id === e.id) : null;
    const st = server ? mcpState(server) : null;
    const tools = st && st.status === "ready" ? st.tools : [];
    const allowed = (server && server.allowedTools) || [];
    const list = gameList();
    if (!list) return;
    list.innerHTML = [
      '<div class="aipp-card">',
      '<label class="aipp-field"><span>Name</span><input class="aipp-input" data-aipp-mcp="name" value="' + esc(e.name) + '" placeholder="My tools"></label>',
      '<label class="aipp-field"><span>Streamable HTTP URL</span><input class="aipp-input" data-aipp-mcp="url" value="' + esc(e.url) + '" placeholder="https://example.com/mcp" spellcheck="false" autocomplete="off"></label>',
      '<label class="aipp-field"><span>Bearer token (optional)</span><input class="aipp-input" data-aipp-mcp="token" value="' + esc(e.token) + '" autocomplete="off" spellcheck="false"></label>',
      '<details class="aipp-detail"><summary>Extra headers (JSON)</summary><div class="aipp-detail-body"><textarea class="aipp-area" data-aipp-mcp="headersText">' + esc(e.headersText || "{}") + "</textarea></div></details>",
      '<label class="aipp-check"><input type="checkbox" data-aipp-mcp="enabled"' + (e.enabled ? " checked" : "") + "><span>Enabled</span></label>",
      '<label class="aipp-check"><input type="checkbox" data-aipp-mcp="autoApprove"' + (e.autoApprove ? " checked" : "") + "><span>Auto-approve every tool on this server</span></label>",
      '<div class="aipp-act"><button type="button" class="aipp-btn primary" data-aipp-act="mcp-save">Save</button>' +
      '<button type="button" class="aipp-btn" data-aipp-act="mcp-test">Test & load tools</button>' +
      (server ? '<button type="button" class="aipp-btn danger" data-aipp-act="mcp-delete">Delete</button>' : "") +
      '<button type="button" class="aipp-btn" data-aipp-act="mcp-cancel">Cancel</button></div>',
      '<p class="aipp-hint">A browser can only reach servers that allow CORS from ' + esc(host()) + ". Tools are shown to the model only after a successful connect.</p>",
      "</div>",
      tools.length
        ? '<div class="aipp-card"><b>Tools</b><p>Checked tools are allowed. Uncheck all to block this server. A newly connected server starts with all tools allowed.</p>' +
          tools.map((t) => '<label class="aipp-check"><input type="checkbox" data-aipp-change="mcpTool" data-tool="' + esc(t.name) + '"' + ((!allowed.length || allowed.includes(t.name)) ? " checked" : "") + "><span>" + esc(t.name) + " — " + esc(String(t.description || "").slice(0, 90)) + "</span></label>").join("") +
          "</div>"
        : "",
      '<div style="height:24px"></div>',
    ].join("");
    openScreen();
    mountToast();
    list.scrollTop = 0;
  }

  async function saveMcpDraft(connect) {
    const d = S.ui.mcpEdit;
    if (!d) return null;
    d.name = String(d.name || "").trim() || "MCP server";
    if (!/^https?:\/\//i.test(String(d.url || ""))) throw new Error("URL must start with http:// or https://.");
    const headers = safeJson(d.headersText, {});
    if (!isObj(headers)) throw new Error("Extra headers must be a JSON object.");
    let server = S.cfg.mcpServers.find((s) => s.id === d.id);
    const wasEnabled = server && server.enabled;
    if (!server) {
      server = { id: uid("mcp"), name: "", url: "", token: "", headers: {}, enabled: true, autoApprove: false, allowedTools: [], toolsCache: [] };
      S.cfg.mcpServers.push(server);
    }
    server.name = d.name;
    server.url = String(d.url).trim();
    server.token = String(d.token || "");
    server.headers = headers;
    server.enabled = !!d.enabled;
    server.autoApprove = !!d.autoApprove;
    await saveConfig();
    S.ui.mcpEdit = { ...d, id: server.id };
    if (connect && server.enabled) {
      mcpDisconnect(server);
      await mcpConnect(server);
      toast("MCP connected", server.name + " · " + mcpState(server).tools.length + " tool(s)");
      S.ui.tab = "tools";
      renderSettings();
      return server;
    }
    if (connect && !server.enabled) {
      S.ui.tab = "tools";
      renderSettings();
      return server;
    }
    if (wasEnabled && !server.enabled) mcpDisconnect(server);
    S.ui.tab = "tools";
    renderSettings();
    return server;
  }

  /* ---------------------------------------------------------------- events */

  function wireDelegates() {
    if (S.ui.wired) return;
    const list = gameList();
    if (!list) return;
    S.ui.wired = true;
    // The composer lives in #aippHost (a sibling of #sList), so clicks must be
    // delegated from the document, not only from the list.
    document.addEventListener("click", handleClick);
    list.addEventListener("change", handleChange);
    list.addEventListener("input", handleInput);
    list.addEventListener("scroll", () => {
      if (S.view !== "chat" || S.ui.rendering) return;
      S.ui.chatStick = list.scrollHeight - list.scrollTop - list.clientHeight < 90;
    }, { passive: true });
    list.addEventListener("toggle", (e) => {
      const d = e.target;
      if (d && d.dataset && d.dataset.aippDetail) S.ui.openDetails[d.dataset.aippDetail] = !!d.open;
    }, true);
  }

  function safe(fn) {
    return (...args) => Promise.resolve(fn(...args)).catch((e) => toast("Error", String((e && e.message) || e), true));
  }

  function handleClick(e) {
    const b = e.target && e.target.closest && e.target.closest("[data-aipp-act]");
    if (!b) return;
    const list = gameList();
    const host = $("aippHost");
    if (!(list && list.contains(b)) && !(host && host.contains(b))) return;
    const act = b.dataset.aippAct;
    const id = b.dataset.id;
    if (act !== "quick") sfx("choice");
    const msg = id && S.chat ? (S.chat.messages || []).find((m) => m.id === id) : null;
    const code = msg ? extractCode(msg.code || msg.content || "") : "";

    const actions = {
      settings: () => {
        S.ui.tab = b.dataset.tab || S.ui.tab || "provider";
        renderSettings();
      },
      tab: () => {
        S.ui.tab = b.dataset.tab;
        renderSettings();
      },
      chats: () => renderChats(),
      models: () => renderModels(),
      mode: () => {
        const order = ["fast", "plan", "deep"];
        const next = order[(order.indexOf(activeMode()) + 1) % order.length];
        setMode(next);
      },
      "set-mode": () => setMode(b.dataset.mode),
      newchat: safe(async () => {
        await createChat();
        S.ui.chatRendered = false;
        S.ui.chatStick = true;
        renderChat();
      }),
      "new-chat": safe(async () => {
        await createChat();
        S.ui.chatRendered = false;
        S.ui.chatStick = true;
        renderChat();
      }),
      "theme-panel": () => {
        S.ui.aiPanel = S.ui.aiPanel === "theme" ? null : "theme";
        renderChat();
      },
      "ig-emoji": () => {
        S.ui.aiPanel = S.ui.aiPanel === "emoji" ? null : "emoji";
        renderChat();
      },
      "ig-sticker": () => {
        S.ui.aiPanel = S.ui.aiPanel === "sticker" ? null : "sticker";
        renderChat();
      },
      aithm: () => {
        const k = b.dataset.theme;
        if (!IG_THEMES[k]) return;
        S.cfg.theme = k;
        lsSet("fl-ws-ai-theme", k);
        S.ui.aiPanel = null;
        saveConfigSoon();
        renderChat();
      },
      aiwp: () => {
        S.ui.aiWp = b.dataset.wp || "";
        lsSet("fl-ws-ai-wp", S.ui.aiWp);
        S.ui.aiPanel = null;
        renderChat();
      },
      aiemo: () => {
        S.ui.draftText = (S.ui.draftText || "") + b.textContent.trim();
        const inp = $("aippIn");
        if (inp) inp.value = S.ui.draftText;
      },
      aistk: () => {
        if (S.run) return;
        const c = b.dataset.code;
        sfx("choice");
        S.ui.aiPanel = null;
        sendMessage("", [{ k: "sticker", code: c, text: String.fromCodePoint(...c.split("-").map((h) => parseInt(h, 16))) }]).catch((e) => setStatus(String((e && e.message) || e)));
      },
      "open-chat": safe(async () => {
        const c = await getChat(id);
        if (!c) return toast("Chat", "That chat is gone.");
        S.chat = c;
        S.ui.chatRendered = false;
        S.ui.chatStick = true;
        renderChat();
      }),
      "rename-chat": safe(async () => {
        const c = await getChat(id);
        if (!c) return;
        const name = typeof prompt === "function" ? prompt("Chat title:", c.title || "New mod") : "";
        if (!name || !String(name).trim()) return;
        c.title = String(name).trim().slice(0, 80);
        c.titleAuto = false;
        await saveChat(c);
        await listChats();
        renderChats();
      }),
      "del-chat": safe(async () => {
        const ok = await confirmModal("Delete chat", "<p>Delete this conversation? This cannot be undone.</p>");
        if (!ok) return;
        await deleteChat(id);
        if (!S.chat) await ensureChat();
        renderChats();
      }),
      "model-pick": safe(() => applyModel(b.dataset.model)),
      "apply-model": safe(() => {
        const inp = $('[data-aipp-field="customModel"]');
        return applyModel(inp && inp.value);
      }),
      "fetch-models": safe(async () => {
        const ids = await fetchModels(settingsProvider());
        toast("Models", ids.length ? ids.length + " model(s) loaded." : "No models returned.");
        if (S.view === "models") renderModels();
        else renderSettings();
      }),
      "test-provider": safe(async () => toast("Connection", await testProvider(settingsProvider()), true)),
      "toggle-key": () => {
        S.ui.showKey = !S.ui.showKey;
        renderSettings();
      },
      "add-provider": safe(async () => {
        const preset = S.ui.newPreset || "openrouter";
        const name = typeof prompt === "function" ? prompt("Name for the new provider:", PROVIDER_PRESETS[preset].name) : "";
        if (name === null) return;
        addProviderProfile(preset, name);
        await saveConfig();
        if (S.chat) await saveChat(S.chat);
        toast("Provider added", providerLabel(settingsProvider()) + " is now active.");
        renderSettings();
      }),
      "rename-provider": safe(async () => {
        const p = settingsProvider();
        const name = typeof prompt === "function" ? prompt("Provider name:", providerLabel(p)) : "";
        if (!name || !renameProviderProfile(p.id, name)) return;
        await saveConfig();
        renderSettings();
      }),
      "remove-provider": safe(async () => {
        const p = settingsProvider();
        if (Object.keys(S.cfg.providers).length <= 1) return toast("Provider", "Keep at least one provider.");
        if (!(await confirmModal("Remove provider", "<p>Remove " + esc(providerLabel(p)) + " and its key?</p>"))) return;
        removeProviderProfile(p.id);
        await saveConfig();
        if (S.chat) await saveChat(S.chat);
        renderSettings();
      }),
      "reset-prompt": () => {
        const p = presetById(S.cfg.systemPromptPreset);
        S.cfg.systemPrompt = p.text;
        saveConfigSoon();
        renderSettings();
      },
      "save-prompt": safe(async () => {
        const name = typeof prompt === "function" ? prompt("Name for this prompt:", "My prompt") : "";
        if (!name) return;
        const text = (S.cfg.systemPrompt || "").trim();
        if (!text) return toast("Prompt", "The prompt is empty.");
        const item = { id: uid("pr"), name: String(name).slice(0, 40), text };
        S.cfg.customPrompts = (S.cfg.customPrompts || []).concat([item]);
        S.cfg.systemPromptPreset = item.id;
        S.cfg.systemPrompt = text;
        await saveConfig();
        renderSettings();
      }),
      "add-mcp": () => {
        S.ui.mcpEdit = { id: "", name: "", url: "", token: "", headersText: "{}", enabled: true, autoApprove: false };
        renderMcpEdit();
      },
      "edit-mcp": () => {
        const s = S.cfg.mcpServers.find((x) => x.id === id);
        if (!s) return;
        S.ui.mcpEdit = { ...s, headersText: JSON.stringify(s.headers || {}, null, 2) };
        renderMcpEdit();
      },
      "connect-mcp": safe(async () => {
        const s = S.cfg.mcpServers.find((x) => x.id === id);
        if (!s) return;
        await mcpConnect(s);
        toast("MCP", "Connected · " + mcpState(s).tools.length + " tool(s)");
        renderSettings();
      }),
      "delete-mcp": safe(async () => {
        const s = S.cfg.mcpServers.find((x) => x.id === id);
        if (!s) return;
        if (!(await confirmModal("Remove MCP server", "<p>Remove " + esc(s.name) + " and its saved tools?</p>"))) return;
        mcpDisconnect(s);
        S.cfg.mcpServers = S.cfg.mcpServers.filter((x) => x.id !== id);
        await saveConfig();
        renderSettings();
      }),
      "mcp-save": safe(() => saveMcpDraft(false)),
      "mcp-test": safe(() => saveMcpDraft(true)),
      "mcp-cancel": () => {
        S.ui.mcpEdit = null;
        S.ui.tab = "tools";
        renderSettings();
      },
      "mcp-delete": safe(async () => {
        const d = S.ui.mcpEdit;
        if (!d || !d.id) return;
        if (!(await confirmModal("Remove MCP server", "<p>Remove this server?</p>"))) return;
        const s = S.cfg.mcpServers.find((x) => x.id === d.id);
        if (s) mcpDisconnect(s);
        S.cfg.mcpServers = S.cfg.mcpServers.filter((x) => x.id !== d.id);
        await saveConfig();
        S.ui.mcpEdit = null;
        S.ui.tab = "tools";
        renderSettings();
      }),
      "export-chats": safe(async () => {
        if (!(await confirmModal("Export chats", "<p>This file includes your messages, attached images/files, tool logs and resume checkpoints. API keys are stripped, but chat content is not redacted.</p>"))) return;
        const data = await exportData(false);
        downloadText("ai-mod-maker-chats.json", JSON.stringify(data, null, 2), "application/json");
      }),
      "export-config": safe(async () => {
        const data = await exportData(false);
        downloadText("ai-mod-maker-settings.json", JSON.stringify({ app: data.app, version: data.version, config: data.config }, null, 2), "application/json");
      }),
      import: () => pickFile(".json,application/json", safe(async (file) => {
        const data = safeJson(await file.text(), null);
        await importData(data);
        await listChats();
        toast("Imported", "Chats and settings loaded.");
        renderSettings();
      })),
      "legacy-import": safe(async () => {
        await migrateLegacy();
        await listChats();
        toast("Import", "Done. Check Your Chats.");
      }),
      "clear-chats": safe(async () => {
        if (!(await confirmModal("Delete all chats", "<p>Every conversation on this device will be deleted.</p>"))) return;
        await clearChats();
        await createChat();
        toast("Deleted", "All chats were removed.");
        renderSettings();
      }),
      "clear-keys": safe(async () => {
        if (!(await confirmModal("Erase keys", "<p>All provider keys and MCP tokens saved on this device will be erased.</p>"))) return;
        for (const p of Object.values(S.cfg.providers)) p.key = "";
        for (const s of S.cfg.mcpServers) s.token = "";
        await saveConfig();
        toast("Erased", "Keys and tokens are gone.");
        renderSettings();
      }),
      wipe: safe(async () => {
        if (!(await confirmModal("Erase everything", "<p>Delete all chats, keys, tokens and settings. This cannot be undone.</p>"))) return;
        await clearChats();
        S.cfg = defaultConfig();
        await saveConfig();
        toast("Erased", "Everything was reset.");
        renderSettings();
      }),
      install: safe(async () => {
        if (!code) return toast("Code", "No code to install.");
        const smoke = await sandboxSmokeTest(code);
        if (smoke && !smoke.ok && !smoke.skipped) {
          const go = await confirmModal("Smoke test failed", "<p>" + esc(smoke.error || "The mod threw while loading with stubbed game globals.") + "</p><p>Install it anyway?</p>");
          if (!go) return toast("Install cancelled", "The mod was not installed.");
        }
        const r = installGeneratedMod(code, S.chat && S.chat.title);
        toast("Mod installed", r.name + " is on. Reload the game if it does not show up.");
      }),
      copy: safe(async () => {
        if (!code) return toast("Code", "No code to copy.");
        toast("Copied", (await copyText(code)) ? "Code copied to clipboard." : "Could not copy; use Download.");
      }),
      download: () => {
        if (!code) return toast("Code", "No code to download.");
        downloadText((S.chat && S.chat.title ? S.chat.title.replace(/[^\w-]+/g, "-").slice(0, 30) : "mod") + ".js", code, "text/javascript");
      },
      improve: () => {
        S.ui.draftText = "Improve the mod above: keep the same feature, fix any issues, and return the complete file again.";
        S.ui.atts = [];
        S.view = "chat";
        renderChat();
        const inp = $("aippIn");
        if (inp) inp.focus();
      },
      retry: safe(() => regenerateLast()),
      "copy-diag": safe(async () => {
        const cp = S.chat && S.chat.resume;
        const text = [
          "AI Mod Maker+ diagnostics",
          "version: " + VERSION,
          "when: " + nowIso(),
          "error: " + ((msg && msg.errorText) || "unknown"),
          "model: " + ((msg && msg.model) || activeModel()),
          "provider: " + ((msg && providerById(msg.providerId)) ? providerLabel(providerById(msg.providerId)) : providerLabel(activeProvider())),
          "resume stage: " + (cp ? cp.stage : "none"),
          "chat: " + (S.chat ? S.chat.id : "none"),
        ].join("\n");
        toast("Diagnostics", (await copyText(text)) ? "Copied (no keys included)." : "Could not copy.");
      }),
      regenerate: safe(async () => {
        if (S.run) return toast("Still working", "Wait for the current reply to finish.");
        const last = S.chat ? [...(S.chat.messages || [])].reverse().find((m) => m.role === "assistant") : null;
        if (msg && last && msg.id !== last.id) return toast("Regenerate", "Regenerate works on the latest reply. Scroll to the bottom first.");
        await regenerateLast();
      }),
      "edit-msg": safe(async () => {
        if (S.run) return toast("Still working", "Wait for the current reply to finish.");
        if (!msg) return;
        const next = typeof prompt === "function" ? prompt("Edit your message:", msg.content || "") : null;
        if (next == null) return;
        const idx = (S.chat.messages || []).findIndex((m) => m.id === msg.id);
        if (idx < 0) return;
        if (!(await confirmModal("Edit message", "<p>This replaces the message and removes every reply after it, so you can send the new version.</p>"))) return;
        S.chat.messages.length = idx + 1;
        S.chat.messages[idx].content = String(next).slice(0, MAX_MESSAGE_CHARS);
        S.chat.resume = null;
        await saveChat(S.chat);
        renderChat();
      }),
      "del-msg": safe(async () => {
        if (S.run) return toast("Still working", "Wait for the current reply to finish.");
        if (!msg) return;
        if (!(await confirmModal("Delete message", "<p>This message and everything after it will be removed from this chat.</p>"))) return;
        const idx = (S.chat.messages || []).findIndex((m) => m.id === msg.id);
        if (idx < 0) return;
        S.chat.messages.length = idx;
        S.chat.resume = null;
        await saveChat(S.chat);
        renderChat();
      }),
      resume: safe(() => resumeRun()),
      "discard-resume": safe(() => discardResume()),
      quick: () => {
        S.ui.draftText = b.textContent.trim();
        const inp = $("aippIn");
        if (inp) {
          inp.value = S.ui.draftText;
          inp.focus();
        }
      },
      "attach-file": () => pickFile(".js,.json,.txt,.md,.html,.css,.csv,.tsv,.xml,.yml,.yaml,.log,text/*", safe(async (file) => {
        S.ui.atts = (S.ui.atts || []).concat([await readAttachment(file, "file")]);
        renderChat();
      })),
      "attach-img": () => pickFile("image/*", safe(async (file) => {
        S.ui.atts = (S.ui.atts || []).concat([await readAttachment(file, "img")]);
        renderChat();
      })),
      "del-att": () => {
        S.ui.atts.splice(+b.dataset.i, 1);
        mountComposer();
      },
      send: () => sendFromComposer(),
      stop: () => stopRun(),
      theme: () => {
        S.cfg.theme = b.dataset.theme;
        applyTheme();
        saveConfigSoon();
      },
    };
    const fn = actions[act];
    if (fn) {
      e.preventDefault();
      fn();
    }
  }

  async function setMode(mode) {
    if (!MODE_INFO[mode]) return;
    S.cfg.mode = mode;
    if (S.chat) S.chat.mode = mode;
    await saveConfig();
    if (S.chat) await saveChat(S.chat);
    if (S.view === "settings") renderSettings();
    else renderChat();
  }

  function handleChange(e) {
    const t = e.target;
    if (!t) return;
    if (t.dataset.aippChange) {
      const what = t.dataset.aippChange;
      if (what === "chatModel") {
        safe(() => applyModel(t.value))();
        return;
      }
      if (what === "provider") {
        const p = providerById(t.value);
        if (!p) return;
        S.cfg.providerId = t.value;
        if (S.chat) {
          S.chat.providerId = t.value;
          S.chat.model = p.model || "";
          saveChatSoon(S.chat);
        }
        saveConfigSoon();
        if (S.view === "models") renderModels();
        else renderSettings();
      } else if (what === "preset") {
        const p = presetById(t.value);
        S.cfg.systemPromptPreset = p.id;
        S.cfg.systemPrompt = p.text || "";
        saveConfigSoon();
        renderSettings();
      } else if (what === "newPreset") {
        S.ui.newPreset = t.value;
      } else if (what === "effort") {
        S.cfg.reasoningEffort = t.value;
        saveConfigSoon();
      } else if (what === "theme") {
        S.cfg.theme = t.value;
        applyTheme();
        saveConfigSoon();
      } else if (what === "modelFilter") {
        S.ui.modelFilter = t.value;
        renderModels();
        const inp = $('[data-aipp-change="modelFilter"]');
        if (inp) {
          inp.focus();
          inp.setSelectionRange(inp.value.length, inp.value.length);
        }
      } else if (what === "chatFilter") {
        S.ui.chatFilter = t.value;
        renderChats();
      } else if (what === "mcpTool") {
        const d = S.ui.mcpEdit;
        const s = d && S.cfg.mcpServers.find((x) => x.id === d.id);
        if (!s) return;
        const name = t.dataset.tool;
        const st = mcpState(s);
        const all = st.tools.map((x) => x.name);
        const set = new Set(s.allowedTools.length ? s.allowedTools.filter((x) => x !== NO_TOOLS) : all);
        t.checked ? set.add(name) : set.delete(name);
        s.allowedTools = set.size ? [...set] : [NO_TOOLS];
        saveConfigSoon();
      }
      return;
    }
    if (t.dataset.aippToggle) {
      const key = t.dataset.aippToggle;
      if (key === "serverEnabled") {
        const s = S.cfg.mcpServers.find((x) => x.id === t.dataset.id);
        if (!s) return;
        s.enabled = t.checked;
        if (!s.enabled) mcpDisconnect(s);
        saveConfigSoon();
        renderSettings();
      } else if (key in S.cfg) {
        S.cfg[key] = t.checked;
        if (key === "rememberKeys" && !t.checked) saveConfig();
        else saveConfigSoon();
        if (key === "localTools") renderSettings();
      }
      return;
    }
    if (t.dataset.aippRange) {
      const key = t.dataset.aippRange;
      S.cfg[key] = num(t.value, 0);
      const label = $("aippTempVal");
      if (label && key === "temperature") label.textContent = t.value;
      saveConfigSoon();
    }
    if (t.dataset.aippField === "headers" && settingsProvider()) {
      const v = safeJson(t.value, null);
      if (!isObj(v)) toast("Headers", "Must be a JSON object; keeping the old value.");
      else {
        settingsProvider().headers = v;
        saveConfigSoon();
      }
    }
    if (t.dataset.aippField === "maxTokens" || t.dataset.aippField === "historyTurns" || t.dataset.aippField === "contextTokens") {
      const key = t.dataset.aippField;
      const lo = key === "maxTokens" ? 256 : key === "contextTokens" ? 4000 : 0;
      const hi = key === "historyTurns" ? 30 : key === "contextTokens" ? 200000 : 32000;
      const fb = key === "maxTokens" ? 8192 : key === "contextTokens" ? 32000 : 10;
      S.cfg[key] = clamp(num(t.value, fb), lo, hi);
      saveConfigSoon();
    }
  }

  function handleInput(e) {
    const t = e.target;
    if (!t) return;
    const field = t.dataset.aippField;
    if (field) {
      if (field === "systemPrompt") {
        S.cfg.systemPrompt = t.value;
        S.cfg.systemPromptPreset = "custom";
        saveConfigSoon();
      } else if (field === "chatFilter" || field === "modelFilter") {
        S.ui[field] = t.value;
      } else if (field === "headers" || field === "maxTokens" || field === "historyTurns" || field === "contextTokens") {
        // Applied on change, so typing JSON or numbers does not fight the field.
      } else {
        const p = settingsProvider();
        if (p) {
          p[field] = t.value;
          if (field === "model" && S.chat) S.chat.model = t.value;
          saveConfigSoon();
          if (field === "model" && S.chat) saveChatSoon(S.chat);
        }
      }
      return;
    }
    if (t.dataset.aippMcp && S.ui.mcpEdit) {
      const key = t.dataset.aippMcp;
      S.ui.mcpEdit[key] = key === "enabled" || key === "autoApprove" ? t.checked : t.value;
    }
  }

  function onWorkshopRowClick(e) {
    if (!S.enabled) return;
    const t = e.target;
    if (!t || !t.closest) return;
    const row = t.closest('[data-w="ai"]');
    if (!row) return;
    const list = gameList();
    if (!list || !list.contains(row)) return;
    if (S.view === "chat" && Date.now() - S.openedAt < 500) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    openPlus("workshop");
  }

  function installRowHook() {
    if (S.hooked) return;
    S.hooked = true;
    // Legacy path: if the game ever re-adds its Make a mod row, capture it before
    // its plain onclick so the workshop file never needs to be edited.
    document.addEventListener("click", onWorkshopRowClick, true);
  }

  /* Standalone entry point: our own Main Menu row in the Custom Mods section.
   * MOD_SWITCH.menuRow is idempotent by id and sorted by order, so re-adding on
   * every menu open is safe when the row was rebuilt. */
  function installMenuHook() {
    if (S.menuHooked) return;
    if (typeof openMainMenu !== "function" || !window.MOD_SWITCH || typeof MOD_SWITCH.menuRow !== "function") return;
    S.menuHooked = true;
    const orig = openMainMenu;
    openMainMenu = function () {
      const r = orig.apply(this, arguments);
      try {
        if (S.enabled) MOD_SWITCH.menuRow("aippRow", 5, "AI Mod Maker+", "Chat with an AI and build a mod", () => openPlus("menu"));
      } catch (e) {
        console.warn("[aipp] menu row", e);
      }
      return r;
    };
    try {
      const title = gameTitle();
      if (title && String(title.textContent || "").trim() === "MAIN MENU") {
        MOD_SWITCH.menuRow("aippRow", 5, "AI Mod Maker+", "Chat with an AI and build a mod", () => openPlus("menu"));
      }
    } catch {}
  }

  function removeHooks() {
    document.removeEventListener("click", onWorkshopRowClick, true);
    S.hooked = false;
    if (S.navObserver) {
      try {
        S.navObserver.disconnect();
      } catch {}
      S.navObserver = null;
    }
    const row = document.getElementById("aippRow");
    if (row) row.remove();
  }

  function installNavObserver() {
    if (S.navObserver) return;
    const title = gameTitle();
    if (!title) return;
    S.navObserver = new MutationObserver(() => {
      const v = String(title.textContent || "").trim();
      const ours = ["MAKE A MOD", "AI SETTINGS", "YOUR CHATS", "PICK A MODEL", "MCP SERVER"];
      if (!ours.includes(v)) unmountComposer();
    });
    S.navObserver.observe(title, { childList: true, characterData: true, subtree: true });
  }
