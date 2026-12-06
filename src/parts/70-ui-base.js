  /* ==========================================================================
   * UI — the chat and its composer. Everything renders inside the game's own
   * #sList / #screen, so the mod looks and moves like the rest of the game.
   * ========================================================================*/

  const gameScreen = () => qs("#screen") || qs(".screen") || document.body;
  const gameList = () => qs("#sList");
  const gameTitle = () => qs("#sTitle");
  const gameBack = () => qs("#sBack");

  const THEMES = {
    dark: {
      bg: "#0d1118", panel: "#161c26", line: "#27303d", tx: "#e9eef6", mu: "#98a5b6",
      acc: "#76a9ff", ok: "#55d39a", warn: "#f6c453", err: "#ff7183", code: "#080c12", soft: "rgba(118,169,255,.07)",
    },
    light: {
      bg: "#f6f8fb", panel: "#ffffff", line: "#dce2ea", tx: "#17202c", mu: "#64748b",
      acc: "#2563eb", ok: "#0f9b6c", warn: "#b7791f", err: "#d13b4c", code: "#f0f3f8", soft: "rgba(37,99,235,.06)",
    },
    purple: {
      bg: "#120b21", panel: "#1d1434", line: "#342552", tx: "#f2ecff", mu: "#a895c7",
      acc: "#a78bfa", ok: "#5eead4", warn: "#fbbf24", err: "#fb7185", code: "#0c0718", soft: "rgba(167,139,250,.09)",
    },
    hacker: {
      bg: "#031007", panel: "#0a2012", line: "#164d2b", tx: "#c9ffd8", mu: "#6fae83",
      acc: "#3dff8a", ok: "#3dff8a", warn: "#d8f07a", err: "#ff6b6b", code: "#020a04", soft: "rgba(61,255,138,.07)",
    },
  };

  function applyTheme() {
    const list = gameList();
    if (!list) return;
    const key = THEMES[S.cfg.theme] ? S.cfg.theme : "dark";
    list.dataset.theme = key;
    list.classList.add("aipp");
    const t = THEMES[key];
    list.style.setProperty("--a-bg", t.bg);
    list.style.setProperty("--a-panel", t.panel);
    list.style.setProperty("--a-line", t.line);
    list.style.setProperty("--a-tx", t.tx);
    list.style.setProperty("--a-mu", t.mu);
    list.style.setProperty("--a-acc", t.acc);
    list.style.setProperty("--a-ok", t.ok);
    list.style.setProperty("--a-warn", t.warn);
    list.style.setProperty("--a-err", t.err);
    list.style.setProperty("--a-code", t.code);
    list.style.setProperty("--a-soft", t.soft);
  }

  function aippCss() {
    if ($("aippStyle")) return;
    const st = document.createElement("style");
    st.id = "aippStyle";
    st.textContent = [
      ".s-list.aipp{background:var(--a-bg);color:var(--a-tx);padding:0;overflow-x:hidden}",
      ".aipp-top{position:sticky;top:0;z-index:4;display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:8px 10px;background:var(--a-bg);border-bottom:1px solid var(--a-line)}",
      ".aipp-pill{border:1px solid var(--a-line);background:var(--a-panel);color:var(--a-tx);border-radius:999px;padding:7px 11px;font:inherit;font-size:12.5px;min-height:36px;cursor:pointer;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}",
      ".aipp-pill.on{border-color:var(--a-acc);color:var(--a-acc)}",
      ".aipp-status{display:none;margin:8px 12px 0;padding:8px 10px;border-radius:10px;background:rgba(255,113,131,.12);color:var(--a-err);font-size:12.5px}",
      ".aipp-status.on{display:block}",
      ".aipp-card{margin:10px;padding:12px;border:1px solid var(--a-line);border-radius:14px;background:var(--a-panel)}",
      ".aipp-card b{display:block;margin-bottom:6px;font-size:15px}",
      ".aipp-card p{margin:0 0 8px;color:var(--a-mu);font-size:13px;line-height:1.45}",
      ".aipp-msg{padding:11px 12px;border-bottom:1px solid var(--a-line)}",
      ".aipp-msg.me{background:var(--a-soft)}",
      ".aipp-who{display:flex;justify-content:space-between;gap:8px;color:var(--a-mu);font-size:11px;text-transform:uppercase;letter-spacing:.05em;margin-bottom:6px}",
      ".aipp-text{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.45;font-size:14px}",
      ".aipp-text.err{color:var(--a-err)}",
      ".aipp-att{display:inline-flex;align-items:center;gap:6px;max-width:100%;margin:0 5px 5px 0;padding:5px 9px;border-radius:999px;background:var(--a-panel);border:1px solid var(--a-line);font-size:12px;color:var(--a-mu)}",
      ".aipp-att img{width:44px;height:44px;border-radius:8px;object-fit:cover}",
      ".aipp-codehead{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:9px;padding:6px 9px;background:var(--a-code);border:1px solid var(--a-line);border-bottom:0;border-radius:10px 10px 0 0;color:var(--a-mu);font-size:11.5px}",
      ".aipp-code{margin:0;padding:10px;background:var(--a-code);border:1px solid var(--a-line);border-radius:0 0 10px 10px;max-height:280px;overflow:auto;font:12px/1.45 ui-monospace,Menlo,Consolas,monospace;color:var(--a-tx);white-space:pre;tab-size:2}",
      ".aipp-act{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}",
      ".aipp-btn{flex:none;border:1px solid var(--a-line);background:var(--a-panel);color:var(--a-tx);border-radius:10px;padding:8px 11px;font:inherit;font-size:12.5px;min-height:38px;cursor:pointer}",
      ".aipp-btn:active{transform:translateY(1px)}",
      ".aipp-btn.primary{background:var(--a-acc);border-color:var(--a-acc);color:#06101f;font-weight:800}",
      ".aipp-btn.danger{color:var(--a-err);border-color:var(--a-err)}",
      ".aipp-btn:disabled{opacity:.45;cursor:default}",
      ".aipp-detail{margin-top:8px;border:1px solid var(--a-line);border-radius:10px;background:var(--a-panel);overflow:hidden}",
      ".aipp-detail>summary{cursor:pointer;padding:9px 11px;font-size:12.5px;color:var(--a-mu);list-style:none}",
      ".aipp-detail>summary::-webkit-details-marker{display:none}",
      ".aipp-detail>summary:before{content:'▸ ';color:var(--a-acc)}",
      ".aipp-detail[open]>summary:before{content:'▾ '}",
      ".aipp-detail .aipp-detail-body{padding:0 11px 10px;font-size:12.5px;line-height:1.5}",
      ".aipp-detail ol,.aipp-detail ul{margin:4px 0;padding-left:20px}",
      ".aipp-detail code{font:11.5px ui-monospace,monospace;color:var(--a-acc)}",
      ".aipp-badge{display:inline-block;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;border:1px solid var(--a-line);color:var(--a-mu)}",
      ".aipp-badge.ok{color:var(--a-ok);border-color:var(--a-ok)}",
      ".aipp-badge.warn{color:var(--a-warn);border-color:var(--a-warn)}",
      ".aipp-badge.err{color:var(--a-err);border-color:var(--a-err)}",
      ".aipp-host{position:absolute;left:0;right:0;bottom:0;z-index:20;background:var(--a-bg);border-top:1px solid var(--a-line);padding:8px 10px calc(8px + env(safe-area-inset-bottom))}",
      ".aipp-chips{display:flex;gap:6px;overflow-x:auto;padding-bottom:8px;scrollbar-width:none}",
      ".aipp-chips::-webkit-scrollbar{display:none}",
      ".aipp-chip{flex:none;border:1px solid var(--a-line);background:var(--a-panel);color:var(--a-mu);border-radius:999px;padding:6px 10px;font:inherit;font-size:11.5px;cursor:pointer;white-space:nowrap}",
      ".aipp-bar{display:flex;align-items:flex-end;gap:7px}",
      ".aipp-in{flex:1;min-width:0;resize:none;max-height:110px;padding:9px 11px;border:1px solid var(--a-line);border-radius:16px;background:var(--a-panel);color:var(--a-tx);font:inherit;font-size:16px;line-height:1.35;outline:none;user-select:text;-webkit-user-select:text}",
      ".aipp-in:focus{border-color:var(--a-acc)}",
      ".aipp-ico{flex:none;width:40px;height:40px;min-width:40px;border:1px solid var(--a-line);border-radius:12px;background:var(--a-panel);color:var(--a-tx);font:inherit;font-size:17px;cursor:pointer;padding:0}",
      ".aipp-ico.go{background:var(--a-acc);color:#06101f;border-color:var(--a-acc);font-weight:800}",
      ".aipp-ico:disabled{opacity:.4}",
      ".aipp-atts{display:flex;flex-wrap:wrap;gap:5px;padding-bottom:7px}",
      ".aipp-dots{display:inline-flex;gap:4px;margin-left:6px}",
      ".aipp-dots i{width:6px;height:6px;border-radius:50%;background:var(--a-acc);animation:aippd 1s infinite}",
      ".aipp-dots i:nth-child(2){animation-delay:.15s}.aipp-dots i:nth-child(3){animation-delay:.3s}",
      "@keyframes aippd{50%{opacity:.25}}",
      ".aipp-tabs{display:flex;gap:5px;overflow-x:auto;margin:10px;padding-bottom:5px}",
      ".aipp-tab{flex:none;border:1px solid var(--a-line);background:var(--a-panel);color:var(--a-mu);border-radius:999px;padding:8px 12px;font:inherit;font-size:12.5px;cursor:pointer;min-height:38px}",
      ".aipp-tab.on{background:var(--a-acc);border-color:var(--a-acc);color:#06101f;font-weight:800}",
      ".aipp-field{display:block;margin:0 0 12px}",
      ".aipp-field>span{display:block;margin-bottom:5px;color:var(--a-mu);font-size:12px}",
      ".aipp-input,.aipp-area,.aipp-select{width:100%;box-sizing:border-box;padding:10px 11px;border:1px solid var(--a-line);border-radius:10px;background:var(--a-code);color:var(--a-tx);font:inherit;font-size:16px;outline:none}",
      ".aipp-area{min-height:150px;resize:vertical;font:13px/1.45 ui-monospace,Menlo,Consolas,monospace;user-select:text;-webkit-user-select:text}",
      ".aipp-select{min-height:42px}",
      ".aipp-input:focus,.aipp-area:focus,.aipp-select:focus{border-color:var(--a-acc)}",
      ".aipp-hint{color:var(--a-mu);font-size:12px;line-height:1.45;margin:5px 0 0}",
      ".aipp-check{display:flex;align-items:flex-start;gap:9px;margin:9px 0;font-size:13.5px;line-height:1.4}",
      ".aipp-check input{width:19px;height:19px;min-width:19px;accent-color:var(--a-acc);margin:1px 0 0}",
      ".aipp-seg{display:flex;gap:5px;margin-bottom:6px}",
      ".aipp-seg .aipp-btn{flex:1;text-align:center}",
      ".aipp-listrow{display:flex;align-items:center;gap:9px;padding:11px;border-bottom:1px solid var(--a-line);cursor:pointer}",
      ".aipp-listrow .t{flex:1;min-width:0}",
      ".aipp-listrow b{display:block;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".aipp-listrow small{display:block;color:var(--a-mu);font-size:11.5px;margin-top:3px}",
      ".aipp-modal{position:absolute;inset:0;z-index:60;background:rgba(0,0,0,.66);display:flex;align-items:flex-end;justify-content:center}",
      ".aipp-modalbox{width:100%;max-height:86%;overflow:auto;background:var(--a-panel);color:var(--a-tx);border-radius:18px 18px 0 0;padding:16px;border-top:1px solid var(--a-line)}",
      ".aipp-modalbox h3{margin:0 0 8px;font-size:16px}",
      ".aipp-modalbox p{margin:0 0 10px;font-size:13.5px;line-height:1.45;color:var(--a-mu)}",
      ".aipp-modalbox pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:180px;overflow:auto;background:var(--a-code);border:1px solid var(--a-line);border-radius:10px;padding:9px;font:11.5px/1.4 ui-monospace,monospace}",
      ".aipp-toast{display:none;position:absolute;left:10px;right:10px;bottom:10px;z-index:80;padding:10px 12px;border-radius:12px;background:var(--a-err);color:#fff;font-size:13px;box-shadow:0 8px 24px rgba(0,0,0,.3)}",
      ".aipp-toast.show{display:block}",
      ".aipp-kv{display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid var(--a-line);font-size:12.5px}",
      ".aipp-kv span:last-child{color:var(--a-mu);text-align:right;overflow-wrap:anywhere}",
      "@media (prefers-reduced-motion:reduce){.aipp-dots i{animation:none}}",
    ].join("\n");
    document.head.append(st);
  }

  const QUICK_PROMPTS = [
    "A yearly tax event that moves money to cash and calls say()",
    "Add a Main Menu button that shows my cash in a jCard",
    "Give +2 Happiness every year, clamped to 100",
    "Fix this mod: keep the feature, remove unsafe code",
    "Make a reversible stat booster with an on/off menu row",
  ];

  function mountToast() {
    let t = $("aippToast");
    if (!t) {
      t = document.createElement("div");
      t.id = "aippToast";
      t.className = "aipp-toast";
      gameScreen().appendChild(t);
    }
  }

  function unmountComposer() {
    const h = $("aippHost");
    if (h) h.remove();
  }

  function setHead(title) {
    const titleEl = gameTitle();
    if (titleEl) titleEl.textContent = title;
    const sub = qs("#sSub");
    if (sub) sub.style.display = "none";
    const back = gameBack();
    if (back) {
      back.innerHTML = typeof BACK_ICON !== "undefined" ? BACK_ICON : "&larr;";
      back.onclick = () => goBack();
    }
  }

  function goBack() {
    sfx("choice");
    unmountComposer();
    if (S.view === "chat") {
      teardown();
      if (window.FL_WORKSHOP && typeof FL_WORKSHOP.open === "function") FL_WORKSHOP.open();
      else if (typeof openMainMenu === "function") openMainMenu();
      return;
    }
    S.view = "chat";
    S.ui.mcpEdit = null;
    renderChat();
  }

  function teardown() {
    unmountComposer();
    const list = gameList();
    if (list) {
      list.classList.remove("aipp");
      delete list.dataset.theme;
      for (const v of ["--a-bg", "--a-panel", "--a-line", "--a-tx", "--a-mu", "--a-acc", "--a-ok", "--a-warn", "--a-err", "--a-code", "--a-soft"]) list.style.removeProperty(v);
    }
    const t = $("aippToast");
    if (t) t.remove();
  }

  function openScreen() {
    const sc = gameScreen();
    if (sc && sc.classList) sc.classList.add("open");
  }

  function keyReady() {
    const p = activeProvider();
    if (!p) return false;
    if (p.type === "google") return !!p.key;
    if (/^https?:\/\/(localhost|127\.0\.0\.1)/i.test(p.base)) return true;
    return !!p.key;
  }

  function toolbarHtml() {
    const p = activeProvider();
    const model = activeModel() || "no model";
    const mode = activeMode();
    const servers = S.cfg.mcpServers.filter((s) => s.enabled).length;
    return [
      '<div class="aipp-top">',
      '<button type="button" class="aipp-pill" data-aipp-act="models" title="Choose model">⚙ ' + esc(model.length > 26 ? model.slice(0, 25) + "…" : model) + "</button>",
      '<button type="button" class="aipp-pill on" data-aipp-act="mode" title="Reasoning depth">' + esc(modeName(mode)) + "</button>",
      servers ? '<button type="button" class="aipp-pill" data-aipp-act="settings" data-tab="tools">MCP ' + servers + "</button>" : "",
      '<button type="button" class="aipp-pill" data-aipp-act="chats">Chats</button>',
      '<button type="button" class="aipp-pill" data-aipp-act="settings" title="Settings">⚙</button>',
      "</div>",
      '<div id="aippStatus" class="aipp-status' + (S.ui.status ? " on" : "") + '">' + esc(S.ui.status || "") + "</div>",
      (p ? "" : '<div class="aipp-card"><b>No provider</b><p>Open Settings and add a key.</p></div>'),
    ].join("");
  }

  function introHtml() {
    if (!keyReady()) {
      return [
        '<div class="aipp-card">',
        "<b>Bring your own key</b>",
        "<p>This add-on does not ship an API key. Keys stay in this browser and go only to the provider you pick.</p>",
        '<button type="button" class="aipp-btn primary" data-aipp-act="settings" data-tab="provider">Add a key</button>',
        "</div>",
      ].join("");
    }
    return (
      '<div class="aipp-card"><b>What do you want the mod to do?</b>' +
      "<p>Describe it plainly. Deep mode plans the file, reviews it and repairs issues before it is shown.</p></div>"
    );
  }

  function attChip(a, i) {
    if (!a) return "";
    if (a.k === "img") return '<span class="aipp-att"><img src="' + esc(a.data) + '" alt="photo"></span>';
    return '<span class="aipp-att">' + esc(a.name || (a.k === "sticker" ? a.text : "file")) + "</span>";
  }

  function detail(summary, body, open, rawSummary) {
    return '<details class="aipp-detail"' + (open ? " open" : "") + "><summary>" + (rawSummary ? summary : esc(summary)) + '</summary><div class="aipp-detail-body">' + body + "</div></details>";
  }

  function planHtml(plan) {
    if (!plan) return "";
    const list = (arr) => (arr && arr.length ? "<ul>" + arr.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>" : "");
    return detail(
      "Plan · " + (plan.goal || "implementation"),
      "<b>Steps</b>" + list(plan.steps) +
        "<b>APIs</b>" + (plan.apis && plan.apis.length ? "<ul>" + plan.apis.map((a) => "<li><code>" + esc(a.name) + "</code> — " + esc(a.why) + "</li>").join("") + "</ul>" : "<p>none listed</p>") +
        "<b>Risks</b>" + list(plan.risks) +
        (plan.openQuestions && plan.openQuestions.length ? "<b>Open questions</b>" + list(plan.openQuestions) : ""),
    );
  }

  function reviewHtml(r) {
    if (!r) return "";
    const badge = r.verdict === "pass" ? '<span class="aipp-badge ok">checked</span>'
      : r.verdict === "fix" ? '<span class="aipp-badge warn">issues</span>'
      : r.verdict === "unchecked" ? '<span class="aipp-badge">not reviewed</span>'
      : '<span class="aipp-badge err">review skipped</span>';
    const issues = (r.issues || []).length
      ? "<ul>" + r.issues.map((i) => "<li><span class=\"aipp-badge " + esc(i.severity) + '">' + esc(i.severity) + "</span> " + esc(i.message) + "</li>").join("") + "</ul>"
      : "<p>No issues found.</p>";
    const diff = r.diff ? "<p>Diff: +" + r.diff.added + " / −" + r.diff.removed + " lines" + (r.diff.sample.length ? "<pre>" + esc(r.diff.sample.join("\n")) + "</pre>" : "") + "</p>" : "";
    return detail(
      "Review " + badge + (r.fixed ? " · auto-fixed" : r.repaired ? " · repaired" : ""),
      issues + diff + (r.static ? "<p>" + r.static.stats.lines + " lines · ~" + r.static.stats.tokens + " tokens</p>" : ""),
      !!(r.issues && r.issues.length),
      true,
    );
  }

  function toolsHtml(log) {
    if (!log || !log.length) return "";
    const body = log
      .map((t) =>
        "<p><b>" + esc(t.name) + "</b> " + (t.isError ? '<span class="aipp-badge err">error</span>' : '<span class="aipp-badge ok">ok</span>') +
        (t.ms ? " " + t.ms + "ms" : "") + "</p>" +
        "<pre>" + esc(JSON.stringify(t.args || {}, null, 2).slice(0, 900)) + "</pre>" +
        "<pre>" + esc(truncate(t.result, 3000)) + "</pre>",
      )
      .join("");
    return detail("Tools used (" + log.length + ")", body);
  }

  function codeCard(m, id) {
    const code = m.code || "";
    if (!code) return "";
    const lines = code.split("\n").length;
    const canInstall = !!window.FL_MODS_USER;
    return (
      '<div class="aipp-codehead"><span>mod.js · ' + lines + " lines · " + fmtBytes(code.length) + "</span>" +
      '<button type="button" class="aipp-btn" data-aipp-act="copy" data-id="' + esc(id) + '" style="min-height:28px;padding:3px 8px">Copy</button></div>' +
      '<pre class="aipp-code">' + esc(code) + "</pre>" +
      '<div class="aipp-act">' +
      (canInstall ? '<button type="button" class="aipp-btn primary" data-aipp-act="install" data-id="' + esc(id) + '">Install mod</button>' : "") +
      '<button type="button" class="aipp-btn" data-aipp-act="download" data-id="' + esc(id) + '">Download</button>' +
      '<button type="button" class="aipp-btn" data-aipp-act="improve" data-id="' + esc(id) + '">Improve</button>' +
      "</div>"
    );
  }

  function msgHtml(m) {
    const id = esc(m.id || "");
    const who = '<div class="aipp-who"><span>' + (m.role === "user" ? "You" : esc(m.model || "AI")) + "</span><span>" + esc(fmtWhen(m.ts)) + "</span></div>";
    if (m.role === "user") {
      const atts = (m.atts || []).map(attChip).join("");
      return '<div class="aipp-msg me">' + who + (atts ? '<div class="aipp-atts">' + atts + "</div>" : "") + '<div class="aipp-text">' + esc(m.content) + "</div></div>";
    }
    if (m.error) {
      return (
        '<div class="aipp-msg">' + who + '<div class="aipp-text err">' + esc(m.errorText || "Something went wrong.") + "</div>" +
        '<div class="aipp-act"><button type="button" class="aipp-btn" data-aipp-act="retry">Retry</button></div></div>'
      );
    }
    const split = m.code ? { prose: m.content || "", code: m.code } : splitAssistant(m.content || "");
    return [
      '<div class="aipp-msg">',
      who,
      m.reasoning && S.cfg.nativeReasoning ? detail("Thinking", '<pre class="aipp-code">' + esc(truncate(m.reasoning, 8000)) + "</pre>") : "",
      planHtml(m.plan),
      split.prose ? '<div class="aipp-text">' + esc(split.prose) + "</div>" : "",
      codeCard({ code: split.code }, id),
      reviewHtml(m.review),
      toolsHtml(m.toolLog),
      "</div>",
    ].join("");
  }

  function pendingHtml() {
    if (!S.run) return "";
    const labels = {
      starting: "Starting",
      tools: "Connecting tools",
      plan: "Planning",
      write: "Writing" + (S.run.stageExtra ? " · " + S.run.stageExtra : ""),
      tool: "Calling " + (S.run.stageExtra || "tool"),
      review: "Reviewing",
      repair: "Repairing",
    };
    const d = S.run.draft;
    const split = splitAssistant(d.content || "");
    return [
      '<div class="aipp-msg">',
      '<div class="aipp-who"><span>' + esc(labels[S.run.stage] || "Working") + '</span><span><span class="aipp-dots"><i></i><i></i><i></i></span></span></div>',
      planHtml(d.plan),
      split.prose ? '<div class="aipp-text">' + esc(split.prose) + "</div>" : "",
      split.code ? '<div class="aipp-codehead"><span>mod.js · writing…</span></div><pre class="aipp-code">' + esc(truncate(split.code, 30000)) + "</pre>" : "",
      d.toolLog && d.toolLog.length ? toolsHtml(d.toolLog) : "",
      "</div>",
    ].join("");
  }

  function composerHtml() {
    const atts = S.ui.atts || [];
    const pending = !!S.run;
    return [
      '<div class="aipp-atts">' + atts.map((a, i) => '<span class="aipp-att">' + (a.k === "img" ? '<img src="' + esc(a.data) + '" alt="">' : "") + esc(a.name || a.text || "file") + '<button type="button" class="aipp-btn" data-aipp-act="del-att" data-i="' + i + '" style="min-height:24px;padding:0 6px">×</button></span>').join("") + "</div>",
      '<div class="aipp-chips">' + QUICK_PROMPTS.map((q) => '<button type="button" class="aipp-chip" data-aipp-act="quick">' + esc(q) + "</button>").join("") + "</div>",
      '<div class="aipp-bar">',
      '<button type="button" class="aipp-ico" data-aipp-act="attach-file" title="Attach a text file">📎</button>',
      '<button type="button" class="aipp-ico" data-aipp-act="attach-img" title="Attach a photo">🖼</button>',
      '<textarea id="aippIn" class="aipp-in" rows="1" placeholder="Describe your mod…" enterkeyhint="send">' + esc(S.ui.draftText || "") + "</textarea>",
      pending
        ? '<button type="button" class="aipp-ico" data-aipp-act="stop" title="Stop">■</button>'
        : '<button type="button" class="aipp-ico go" data-aipp-act="send" title="Send">➤</button>',
      "</div>",
    ].join("");
  }

  function mountComposer() {
    unmountComposer();
    if (S.view !== "chat") return;
    const host = document.createElement("div");
    host.id = "aippHost";
    host.className = "aipp-host";
    host.innerHTML = composerHtml();
    gameScreen().appendChild(host);
    const inp = $("aippIn", host);
    if (inp) {
      const grow = () => {
        inp.style.height = "auto";
        inp.style.height = Math.max(40, Math.min(inp.scrollHeight, 110)) + "px";
      };
      grow();
      inp.oninput = () => {
        S.ui.draftText = inp.value;
        grow();
      };
      inp.onkeydown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          sendFromComposer();
        }
      };
    }
    const sp = $("aippSpacer");
    if (sp) sp.style.height = host.offsetHeight + 8 + "px";
  }

  function sendFromComposer() {
    const inp = $("aippIn");
    const text = (inp && inp.value ? inp.value : S.ui.draftText || "").trim();
    const atts = (S.ui.atts || []).slice();
    if ((!text && !atts.length) || S.run) return;
    S.ui.draftText = "";
    S.ui.atts = [];
    const host = $("aippHost");
    if (host) {
      const i = $("aippIn", host);
      if (i) i.value = "";
    }
    sfx("choice");
    sendMessage(text, atts).catch((e) => setStatus(String((e && e.message) || e)));
  }

  function renderChat() {
    const list = gameList();
    if (!list) return;
    applyTheme();
    setHead("MAKE A MOD");
    S.view = "chat";
    const msgs = S.chat ? S.chat.messages || [] : [];
    const body = [
      toolbarHtml(),
      introHtml() + msgs.map(msgHtml).join("") + pendingHtml(),
      '<div id="aippSpacer" style="height:140px"></div>',
    ].join("");
    list.innerHTML = body;
    openScreen();
    mountComposer();
    mountToast();
    list.scrollTop = list.scrollHeight;
    setStatus(S.ui.status || "");
  }
