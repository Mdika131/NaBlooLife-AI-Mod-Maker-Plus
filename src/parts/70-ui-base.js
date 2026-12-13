  /* ==========================================================================
   * UI — keeps the stock "Make a mod" DM layout: bubbles, avatar, time marks,
   * model picker, IG themes, wallpapers, emoji/file/photo/sticker bar. The new
   * controls (provider, mode, MCP, settings) sit on top of that layout.
   * ========================================================================*/

  const gameScreen = () => qs("#screen") || qs(".screen") || document.body;
  const gameList = () => qs("#sList");
  const gameTitle = () => qs("#sTitle");
  const gameBack = () => qs("#sBack");

  // Same palettes and variable order as workshop.js, so saved themes carry over.
  const IG_THEMES = {
    dark: ["Instagram", "#0b0d10", "#f5f6f8", "#8a8f98", "#1f2329", "#2c3037", "#262a30", "#4b5cf5", "#fff", "#1b1e24", "#16181c", "#6d7cff", "#cfe3ff", "#323741", "#fff", "#3a49d0", "#5566ff"],
    light: ["Light", "#ffffff", "#111111", "#737373", "#e6e6e6", "#dbdbdb", "#efefef", "#4b5cf5", "#fff", "#f5f5f5", "#f5f5f5", "#4b5cf5", "#1d3b6e", "#dbdbdb", "#111", "#3a49d0", "#5566ff"],
    purple: ["Midnight", "#100a1f", "#f3ecff", "#9a8bb8", "#241a3d", "#35295a", "#2a2045", "#8b5cf6", "#fff", "#1d1535", "#1a1230", "#a78bfa", "#e0d4ff", "#3b2d63", "#fff", "#6d3fd6", "#8b5cf6"],
    hacker: ["Hacker", "#020a04", "#c8ffd4", "#4f8f62", "#0f2a17", "#174d2a", "#0d2316", "#12a150", "#02150a", "#0a1a10", "#08150d", "#3dff8a", "#7dffa8", "#14391f", "#c8ffd4", "#0c7a3a", "#12a150"],
    sunset: ["Sunset", "#1a0d0f", "#fff1ea", "#c0948a", "#3a1c1f", "#55292c", "#3a1f22", "#f2603c", "#fff", "#2a1517", "#261215", "#ff8a5c", "#ffd9c7", "#5a2e31", "#fff", "#c8472a", "#f2603c"],
    pink: ["Pink", "#fff5f9", "#3a1226", "#a86a86", "#f5d5e3", "#eebfd3", "#fbe3ee", "#ec4899", "#fff", "#fde8f1", "#fde8f1", "#ec4899", "#7a1d4d", "#f5c7db", "#3a1226", "#be2f78", "#ec4899"],
    ocean: ["Ocean", "#06141c", "#e6f6ff", "#7fa6b8", "#12303f", "#1b4a60", "#0f2a38", "#0ea5e9", "#fff", "#0c2230", "#0a1d29", "#38bdf8", "#bfeaff", "#174a63", "#fff", "#0a78ad", "#0ea5e9"],
  };
  const IG_VARS = ["bg", "tx", "mu", "ln", "ln2", "rx", "sx", "sxt", "card", "pan", "acc", "code", "btn2", "btn2t", "fm", "fm2"];
  const STICKERS = ["1f602", "1f60d", "1f60e", "1f62d", "1f621", "1f631", "1f914", "1f973", "1f970", "1f525", "2764-fe0f", "1f389", "1f64f", "1f4af", "1f62e", "1f634", "1f917", "1f644", "1f91d", "1f440", "1f9e0", "1f47b", "1f916", "1f680", "1f431", "1f436", "1f3c6"];
  const EMOJIS = ["😀", "😂", "🤣", "😍", "😎", "😭", "😡", "😱", "🤔", "🥳", "🔥", "❤️", "👍", "👎", "🙏", "💯", "✨", "🎉", "💀", "👀", "🤝", "🚀"];

  const themeName = () => (IG_THEMES[S.cfg.theme] ? S.cfg.theme : "dark");
  const pal = () => IG_THEMES[themeName()];
  const igVars = () => IG_VARS.map((v, i) => "--" + v + ":" + pal()[i + 1]).join(";");
  const igLight = () => themeName() === "light" || themeName() === "pink";
  const wallpaperList = () => {
    const w = window.FL_WALLPAPERS;
    if (!w) return [];
    if (Array.isArray(w.list)) return w.list;
    if (typeof w.list === "function") return w.list();
    return [];
  };
  const wallpaperSrc = (id) => {
    const w = wallpaperList().find((x) => x.id === id);
    return w && w.src ? w.src : "";
  };

  function applyTheme() {
    const list = gameList();
    if (!list) return;
    const p = pal();
    list.classList.add("aipp");
    list.dataset.theme = themeName();
    IG_VARS.forEach((v, i) => list.style.setProperty("--" + v, p[i + 1]));
    // Aliases used by the settings dialogs and modal.
    list.style.setProperty("--a-bg", p[1]);
    list.style.setProperty("--a-panel", p[10]);
    list.style.setProperty("--a-line", p[5]);
    list.style.setProperty("--a-tx", p[2]);
    list.style.setProperty("--a-mu", p[3]);
    list.style.setProperty("--a-acc", p[8]);
    list.style.setProperty("--a-ok", p[12]);
    list.style.setProperty("--a-warn", p[13]);
    list.style.setProperty("--a-err", "#ff7183");
    list.style.setProperty("--a-code", p[9]);
    list.style.setProperty("--a-soft", p[14]);
  }

  /* The stock CSS is reused when workshop.js is loaded. The copy below is
   * injected only when running this mod on its own (harness / tests). */
  function igCss() {
    if ($("wsIgCss") || $("aippIgCss")) return;
    const st = document.createElement("style");
    st.id = "aippIgCss";
    st.textContent = [
      ".ig{display:flex;flex-direction:column;min-height:100%;background:var(--bg);color:var(--tx);font-size:15px}",
      ".ig-head{display:flex;align-items:center;gap:12px;padding:10px 14px;border-bottom:1px solid var(--ln);position:sticky;top:0;z-index:2;background:var(--bg)}",
      ".ig-av{width:40px;height:40px;border-radius:50%;background:var(--rx);object-fit:contain;padding:7px;flex:none;box-sizing:border-box}",
      ".ig-head select{background:transparent;color:var(--mu);border:0;font:inherit;font-size:12.5px;padding:0;max-width:100%;outline:none}.ig-head option{background:var(--pan);color:var(--tx)}",
      ".ig-head .pal{margin-left:auto;border:0;background:none;color:var(--tx);cursor:pointer;padding:4px;display:flex}.ig-head b{display:block;font-size:15px}.ig-hint{padding:26px 22px;text-align:center;color:var(--mu);font-size:13.5px;line-height:1.4}",
      ".ig-msgs{flex:1;padding:10px 12px 6px;display:flex;flex-direction:column}",
      ".ig-sw{display:flex;flex-direction:column;align-items:center;gap:4px;width:64px;font-size:11px;color:var(--mu)}.ig-sw i{width:34px;height:34px;border-radius:50%;border:3px solid var(--ln2);box-sizing:border-box}.ig-sw.on i{border-color:var(--acc)}.ig-panel .ig-sw{border:0;background:none;cursor:pointer;font-size:11px}",
      ".ig-time{align-self:center;margin:12px 0 8px;font-size:11.5px;color:var(--mu)}",
      ".ig-row{display:flex;align-items:flex-end;gap:8px;margin:2px 0}.ig-row.me{justify-content:flex-end}.ig-row .ig-av{width:28px;height:28px;padding:5px}",
      ".ig-col{display:flex;flex-direction:column;max-width:76%;gap:3px}.ig-row.me .ig-col{align-items:flex-end}",
      ".ig-b{padding:9px 14px;border-radius:20px;background:var(--rx);overflow-wrap:anywhere;line-height:1.35;white-space:pre-wrap}.me .ig-b{background:var(--sx);color:var(--sxt)}",
      ".ig-b.fail{opacity:.65}.ig-fail{color:#ff5b6b;font-size:12px;cursor:pointer;text-align:right;padding:0 4px}",
      ".ig-b img.ph{display:block;max-width:100%;max-height:260px;border-radius:14px}.ig-b.pic{padding:3px;background:transparent!important}",
      ".ig-st{width:120px;height:120px;object-fit:contain}.ig-file{display:flex;align-items:center;gap:8px;padding:9px 14px;border-radius:20px;background:var(--card);border:1px solid var(--ln2);font-size:13px}.me .ig-file{background:var(--fm);border-color:var(--fm2)}",
      ".ig-code{margin:6px -6px 0;padding:10px;background:var(--bg);border:1px solid var(--ln2);border-radius:12px;font:12px/1.4 ui-monospace,Consolas,monospace;max-height:170px;overflow:auto;white-space:pre;color:var(--code)}",
      ".ig-act{display:flex;gap:8px;margin-top:6px}.ig-act button{flex:1;border:0;border-radius:18px;padding:8px 10px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;background:var(--sx);color:#fff}.ig-act button.s{background:var(--btn2);color:var(--btn2t)}",
      ".ig-dots{display:inline-flex;gap:4px;padding:3px 0}.ig-dots i{width:7px;height:7px;border-radius:50%;background:var(--mu);animation:igd 1s infinite}.ig-dots i:nth-child(2){animation-delay:.15s}.ig-dots i:nth-child(3){animation-delay:.3s}@keyframes igd{50%{opacity:.25}}",
      ".ig-bar{position:sticky;bottom:0;background:var(--bg);padding:8px 10px 10px}",
      ".ig-chips{display:flex;gap:8px;overflow-x:auto;padding:0 4px 8px}.ig-chip{position:relative;flex:none;max-width:150px;height:56px;display:flex;align-items:center;border-radius:12px;background:var(--card);border:1px solid var(--ln2);overflow:hidden;font-size:12px;padding:0 26px 0 10px;white-space:nowrap;text-overflow:ellipsis}.ig-chip img{height:56px;margin:0 -26px 0 -10px;width:150px;object-fit:cover}.ig-chip u{position:absolute;right:4px;top:2px;text-decoration:none;cursor:pointer;background:#000a;border-radius:50%;width:20px;height:20px;line-height:20px;text-align:center}",
      ".ig-panel{display:flex;flex-wrap:wrap;gap:6px;max-height:150px;overflow:auto;padding:8px;margin-bottom:8px;border-radius:16px;background:var(--pan);border:1px solid var(--rx)}.ig-panel button{border:0;background:none;font-size:26px;cursor:pointer;padding:2px 4px;border-radius:8px}.ig-panel button img{width:48px;height:48px;object-fit:contain;display:block}",
      ".ig-pill{display:flex;align-items:flex-end;gap:6px;padding:6px 10px;border:1px solid var(--ln2);border-radius:26px;background:var(--bg);color:var(--tx)}",
      ".ig-pill button{flex:none;border:0;background:none;color:var(--tx);cursor:pointer;padding:4px;display:flex;align-items:center}.ig-pill button:disabled{opacity:.4}.ig-pill button.go{color:var(--acc)}",
      ".ig-pill textarea{flex:1;min-width:0;border:0;outline:none;background:transparent;color:var(--tx);font:inherit;font-size:16px;resize:none;min-height:26px;max-height:110px;user-select:text;-webkit-user-select:text;pointer-events:auto;padding:7px 2px;line-height:1.3}.ig-pill textarea::placeholder{color:var(--mu)}",
    ].join("\n");
    document.head.append(st);
  }

  function aippCss() {
    igCss();
    if ($("aippExtraCss")) return;
    const st = document.createElement("style");
    st.id = "aippExtraCss";
    st.textContent = [
      ".s-list.aipp{background:var(--bg);color:var(--tx);padding:0;overflow-x:hidden;scrollbar-width:thin;scrollbar-color:var(--ln2) transparent;scrollbar-gutter:stable}",
      ".s-list.aipp::-webkit-scrollbar{width:7px;height:7px}",
      ".s-list.aipp::-webkit-scrollbar-track{background:transparent}",
      ".s-list.aipp::-webkit-scrollbar-thumb{background:var(--ln2);border-radius:999px;border:2px solid var(--bg);background-clip:padding-box}",
      ".s-list.aipp::-webkit-scrollbar-thumb:hover{background:var(--acc);border-color:var(--bg)}",
      ".s-list.aipp .ig-code::-webkit-scrollbar,.s-list.aipp .aipp-area::-webkit-scrollbar,.s-list.aipp .ig-panel::-webkit-scrollbar{width:6px;height:6px}",
      ".s-list.aipp .ig-code::-webkit-scrollbar-track,.s-list.aipp .aipp-area::-webkit-scrollbar-track,.s-list.aipp .ig-panel::-webkit-scrollbar-track{background:transparent}",
      ".s-list.aipp .ig-code::-webkit-scrollbar-thumb,.s-list.aipp .aipp-area::-webkit-scrollbar-thumb,.s-list.aipp .ig-panel::-webkit-scrollbar-thumb{background:var(--ln2);border-radius:999px}",
      ".s-list.aipp .ig-code,.s-list.aipp .aipp-area,.s-list.aipp .ig-panel{scrollbar-width:thin;scrollbar-color:var(--ln2) transparent}",
      ".aipp-card{margin:10px;padding:12px;border:1px solid var(--ln2);border-radius:14px;background:var(--pan)}",
      ".aipp-card b{display:block;margin-bottom:6px;font-size:15px}",
      ".aipp-card p{margin:0 0 8px;color:var(--mu);font-size:13px;line-height:1.45}",
      ".aipp-field{display:block;margin:0 0 12px}",
      ".aipp-field>span{display:block;margin-bottom:5px;color:var(--mu);font-size:12px}",
      ".aipp-input,.aipp-area,.aipp-select{width:100%;box-sizing:border-box;padding:10px 11px;border:1px solid var(--ln2);border-radius:10px;background:var(--bg);color:var(--tx);font:inherit;font-size:16px;outline:none}",
      ".aipp-area{min-height:150px;resize:vertical;font:13px/1.45 ui-monospace,Menlo,Consolas,monospace;user-select:text;-webkit-user-select:text}",
      ".aipp-select{min-height:42px}",
      ".aipp-input:focus,.aipp-area:focus,.aipp-select:focus{border-color:var(--acc)}",
      ".aipp-hint{color:var(--mu);font-size:12px;line-height:1.45;margin:5px 0 0}",
      ".aipp-check{display:flex;align-items:flex-start;gap:9px;margin:9px 0;font-size:13.5px;line-height:1.4}",
      ".aipp-check input{width:19px;height:19px;min-width:19px;accent-color:var(--acc);margin:1px 0 0}",
      ".aipp-seg{display:flex;gap:5px;margin-bottom:6px}",
      ".aipp-seg .aipp-btn{flex:1;text-align:center}",
      ".aipp-tabs{display:flex;gap:5px;overflow-x:auto;margin:10px;padding-bottom:5px}",
      ".aipp-tab{flex:none;border:1px solid var(--ln2);background:var(--pan);color:var(--mu);border-radius:999px;padding:8px 12px;font:inherit;font-size:12.5px;cursor:pointer;min-height:38px}",
      ".aipp-tab.on{background:var(--acc);border-color:var(--acc);color:#06101f;font-weight:800}",
      ".aipp-btn{flex:none;border:1px solid var(--ln2);background:var(--pan);color:var(--tx);border-radius:10px;padding:8px 11px;font:inherit;font-size:12.5px;min-height:38px;cursor:pointer}",
      ".aipp-btn.primary{background:var(--acc);border-color:var(--acc);color:#06101f;font-weight:800}",
      ".aipp-btn.danger{color:#ff7183;border-color:#ff7183}",
      ".aipp-listrow{display:flex;align-items:center;gap:9px;padding:11px;border-bottom:1px solid var(--ln2);cursor:pointer}",
      ".aipp-listrow .t{flex:1;min-width:0}",
      ".aipp-listrow b{display:block;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".aipp-listrow small{display:block;color:var(--mu);font-size:11.5px;margin-top:3px}",
      ".aipp-detail{margin-top:8px;border:1px solid var(--ln2);border-radius:10px;background:var(--pan);overflow:hidden}",
      ".aipp-detail>summary{cursor:pointer;padding:9px 11px;font-size:12.5px;color:var(--mu);list-style:none}",
      ".aipp-detail>summary::-webkit-details-marker{display:none}",
      ".aipp-detail .aipp-detail-body{padding:0 11px 10px;font-size:12.5px;line-height:1.5}",
      ".aipp-status{display:none;margin:8px 12px 0;padding:8px 10px;border-radius:10px;background:rgba(255,113,131,.12);color:#ff7183;font-size:12.5px}",
      ".aipp-status.on{display:block}",
      ".aipp-modal{position:absolute;inset:0;z-index:60;background:rgba(0,0,0,.7);display:flex;align-items:flex-end;justify-content:center}",
      ".aipp-modalbox{width:100%;max-height:86%;overflow:auto;background:var(--pan);color:var(--tx);border-radius:18px 18px 0 0;padding:16px;border-top:1px solid var(--ln2)}",
      ".aipp-modalbox h3{margin:0 0 8px;font-size:16px}",
      ".aipp-modalbox p{margin:0 0 10px;font-size:13.5px;line-height:1.45;color:var(--mu)}",
      ".aipp-modalbox pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:180px;overflow:auto;background:var(--bg);border:1px solid var(--ln2);border-radius:10px;padding:9px;font:11.5px/1.4 ui-monospace,monospace}",
      ".s-list.aipp .ig-head{gap:5px;padding:8px 8px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}",
      ".s-list.aipp .ig-head::-webkit-scrollbar{display:none}",
      ".s-list.aipp .ig-head .ig-av{width:34px;height:34px;padding:6px}",
      ".s-list.aipp .ig-head b{white-space:nowrap;font-size:13px;flex:none}",
      ".s-list.aipp .ig-head select{font-size:11px;max-width:68px;flex:none}",
      ".s-list.aipp .ig-head .ipal{border:1px solid var(--ln2);background:var(--pan);color:var(--tx);border-radius:999px;padding:4px 6px;font:inherit;font-size:10.5px;cursor:pointer;white-space:nowrap;flex:none;min-width:24px;text-align:center}",
      ".s-list.aipp .ig-head .pal{margin-left:0!important;flex:none}",
      ".s-list.aipp .ipal.on{color:var(--acc);border-color:var(--acc)}",
      ".s-list.aipp .ix{margin:5px 0 0;border:1px solid var(--ln2);border-radius:12px;background:var(--pan);overflow:hidden}",
      ".s-list.aipp .ix>summary{cursor:pointer;padding:8px 10px;font-size:12px;color:var(--mu);list-style:none}",
      ".s-list.aipp .ix>summary::-webkit-details-marker{display:none}",
      ".s-list.aipp .ix>summary:before{content:'▸ ';color:var(--acc)}",
      ".s-list.aipp .ix[open]>summary:before{content:'▾ '}",
      ".s-list.aipp .ix .ixb{padding:0 10px 9px;font-size:12px;line-height:1.45}",
      ".s-list.aipp .ix ol,.s-list.aipp .ix ul{margin:3px 0;padding-left:18px}",
      ".s-list.aipp .ix code{font:11px ui-monospace,monospace;color:var(--acc)}",
      ".s-list.aipp .ibadge{display:inline-block;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:800;text-transform:uppercase;border:1px solid var(--ln2);color:var(--mu)}",
      ".s-list.aipp .ibadge.ok{color:var(--acc);border-color:var(--acc)}.s-list.aipp .ibadge.warn{color:var(--warn);border-color:var(--warn)}.s-list.aipp .ibadge.err{color:#ff7183;border-color:#ff7183}",
      ".s-list.aipp .ig-act{flex-wrap:wrap}",
      ".s-list.aipp .ig-act button{flex:1 1 auto;min-width:62px;white-space:nowrap;font-size:12px;padding:8px 7px}",
      ".s-list.aipp .iact{margin-top:7px;display:flex;gap:6px;flex-wrap:wrap}",
      ".s-list.aipp .iact button{border:0;background:var(--sx);color:#fff;border-radius:18px;padding:7px 11px;font:inherit;font-size:12px;font-weight:700;cursor:pointer;min-height:34px}",
      ".s-list.aipp .iact button.pri{background:var(--acc);border-color:var(--acc);color:#06101f;font-weight:800}",
      ".s-list.aipp .ierr{color:#ff7183}",
      ".s-list.aipp .aipp-resume{margin:10px 12px;padding:12px;border:1px solid var(--ln2);border-radius:14px;background:var(--pan);color:var(--tx);font-size:13px;line-height:1.45}",
      ".s-list.aipp .aipp-resume b{display:block;margin-bottom:4px;font-size:14px}",
      ".s-list.aipp .aipp-resume p{margin:0 0 9px;color:var(--mu);font-size:12.5px}",
      ".aipp-host{position:absolute;left:0;right:0;bottom:0;z-index:20;pointer-events:auto}",
      ".aipp-host .ig-bar{position:static;padding-bottom:calc(8px + env(safe-area-inset-bottom))}",
      ".aipp-host .ig-chip.quick{height:auto;display:inline-block;padding:7px 11px;border-radius:999px;white-space:nowrap;max-width:none;font-size:11.5px;color:var(--tx);cursor:pointer}",
      ".ig-chip button.ig-chip-x{position:absolute;right:4px;top:2px;width:20px;height:20px;border:0;border-radius:50%;background:#000a;color:#fff;font:inherit;font-size:12px;line-height:20px;text-align:center;cursor:pointer;padding:0}",
      ".aipp-toast{display:none;position:absolute;left:10px;right:10px;bottom:10px;z-index:80;padding:10px 12px;border-radius:12px;background:#ff5b6b;color:#fff;font-size:13px;box-shadow:0 8px 24px rgba(0,0,0,.3)}",
      ".aipp-toast.show{display:block}",
      "@media (prefers-reduced-motion:reduce){.ig-dots i{animation:none}}",
    ].join("\n");
    document.head.append(st);
  }

  const QUICK_PROMPTS = [
    "A yearly tax event that moves money to cash and calls say()",
    "Add a Main Menu button that shows my cash in a jCard",
    "Give +2 Happiness every year, clamped to 100",
    "Fix this mod: keep the feature, remove unsafe code",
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
    S.ui.composerSig = "";
  }

  function composerSignature() {
    const atts = (S.ui.atts || []).map((a) => a.k + ":" + (a.name || "") + ":" + (a.data ? a.data.length : (a.text || "").length)).join("|");
    return [atts, S.ui.aiPanel || "", S.run ? 1 : 0, S.ui.aiWp || "", S.cfg ? S.cfg.theme : ""].join("~");
  }

  function syncComposerSpacer() {
    const host = $("aippHost");
    const sp = $("aippSpacer");
    if (host && sp) sp.style.height = host.offsetHeight + 8 + "px";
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
    if (S.view === "chat") {
      teardown();
      if (window.FL_WORKSHOP && typeof FL_WORKSHOP.open === "function") FL_WORKSHOP.open();
      else if (typeof openMainMenu === "function") openMainMenu();
      return;
    }
    S.view = "chat";
    S.ui.mcpEdit = null;
    S.ui.chatRendered = false;
    S.ui.chatStick = true;
    renderChat();
  }

  function teardown() {
    unmountComposer();
    const list = gameList();
    if (list) {
      list.classList.remove("aipp");
      delete list.dataset.theme;
      for (const v of IG_VARS.concat(["a-bg", "a-panel", "a-line", "a-tx", "a-mu", "a-acc", "a-ok", "a-warn", "a-err", "a-code", "a-soft"])) list.style.removeProperty("--" + v);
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
    if (p.key) return true;
    return p.type !== "google" && /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(p.base);
  }

  function modelOptions() {
    const p = activeProvider();
    const own = (p && p.models ? p.models : []).filter(isChatModel);
    const opt = (m) => '<option value="' + esc(m) + '"' + (m === chatModel() ? " selected" : "") + ">" + esc(m.replace(":free", "")) + "</option>";
    if (p && p.stockKey) {
      const current = chatModel();
      const placeholder = current && STOCK_MODELS.includes(current) ? "" : '<option value="" disabled selected>Select a model…</option>';
      return '<optgroup label="LiteRouter">' + placeholder + STOCK_MODELS.map(opt).join("") + "</optgroup>";
    }
    const ids = [...new Set([...own, chatModel()].filter(Boolean))].filter(isChatModel);
    const placeholder = chatModel() && ids.includes(chatModel()) ? "" : '<option value="" disabled selected>Select a model…</option>';
    return placeholder + '<optgroup label="' + esc(providerLabel(p)) + '">' + ids.map(opt).join("") + "</optgroup>";
  }

  const svgIcon = (paths) =>
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + paths + "</svg>";
  const IG_ICON = {
    smile: svgIcon('<circle cx="12" cy="12" r="9.5"/><path d="M8 14.2c1.4 2.1 2.3 2.1 4 2.1s3-.7 4-2.1"/><circle cx="9" cy="9.7" r=".6" fill="currentColor"/><circle cx="15" cy="9.7" r=".6" fill="currentColor"/>'),
    img: svgIcon('<rect x="3" y="3.5" width="18" height="17" rx="3.5"/><circle cx="9" cy="9.5" r="1.6"/><path d="M3.5 17l5-4.5 4 3.5 3-2.5 5 4.5"/>'),
    sticker: svgIcon('<path d="M20.5 12.5V9a5.5 5.5 0 0 0-5.5-5.5H9A5.5 5.5 0 0 0 3.5 9v6A5.5 5.5 0 0 0 9 20.5h3.5z"/><path d="M20.5 12.5A8 8 0 0 0 12.5 20.5"/>'),
    clip: svgIcon('<path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7-7l8.5-8.5a3.4 3.4 0 0 1 4.8 4.8l-8.5 8.5a1.8 1.8 0 0 1-2.5-2.5l7.8-7.8"/>'),
    theme: svgIcon('<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-.9 2-1.8 0-1.2-1-1.6-1-2.7 0-.9.7-1.5 1.6-1.5H17a4 4 0 0 0 4-4C21 6.8 17 3 12 3z"/>'),
    gear: svgIcon('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6V21h-4v-.1A1.7 1.7 0 0 0 8.9 19.3a1.7 1.7 0 0 0-1.9.3l-.1.1-2.8-2.8.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H3v-4h.1A1.7 1.7 0 0 0 4.7 8.9a1.7 1.7 0 0 0-.3-1.9l-.1-.1 2.8-2.8.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6V3h4v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1 2.8 2.8-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1H21v4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    send: svgIcon('<path d="M21 3L10.5 13.5M21 3l-6.5 18-4-7.5L3 9.5z"/>'),
  };

  function headerHtml() {
    const servers = S.cfg.mcpServers.filter((s) => s.enabled).length;
    return [
      '<div class="ig-head" style="' + igVars() + '">',
      '<img class="ig-av" src="emoji/2728.png" alt="">',
      "<div><b>Mod maker+</b><select aria-label=\"Model\" data-aipp-change=\"chatModel\" title=\"Model\">" + modelOptions() + "</select></div>",
      '<button type="button" class="ipal" data-aipp-act="settings" data-tab="provider" title="' + esc(providerLabel(activeProvider())) + '">' + esc(providerLabel(activeProvider()).slice(0, 9)) + "</button>",
      '<button type="button" class="ipal on" data-aipp-act="mode" title="Reasoning depth">' + esc(modeName(activeMode())) + "</button>",
      servers ? '<button type="button" class="ipal" data-aipp-act="settings" data-tab="tools">MCP ' + servers + "</button>" : "",
      (S.chat && S.chat.messages.length) ? '<button type="button" class="ipal" data-aipp-act="new-chat">New chat</button>' : "",
      '<button type="button" class="ipal" data-aipp-act="chats">Chats</button>',
      '<button type="button" class="pal" data-aipp-act="theme-panel" title="Theme / wallpaper">' + IG_ICON.theme + "</button>",
      '<button type="button" class="pal" data-aipp-act="settings" title="Settings">' + IG_ICON.gear + "</button>",
      "</div>",
    ].join("");
  }

  function modelReady() {
    const p = activeProvider();
    return !!(chatModel() || (p && p.model));
  }

  function introHtml() {
    if (!keyReady()) {
      return '<div class="ig-hint" style="margin-top:14px">No key on the active profile. Use the Workshop\'s built-in key, or add your own in Settings.</div>' +
        '<div class="iact" style="padding:0 14px"><button class="pri" type="button" data-aipp-act="use-stock-key">Use Workshop stock key</button>' +
        '<button type="button" data-aipp-act="settings" data-tab="provider">Add my key</button></div>';
    }
    if (!modelReady()) {
      return '<div class="ig-hint" style="margin-top:14px">No model selected. Fetch the provider\'s models, or type a model id in Settings.</div>' +
        '<div class="iact" style="padding:0 14px"><button class="pri" type="button" data-aipp-act="settings" data-tab="provider">Choose a model</button></div>';
    }
    return '<div class="ig-hint">Describe the mod you want and send it. The AI writes it and you install it with one tap. Deep mode plans and reviews the file first.</div>';
  }

  function resumeHtml() {
    const cp = S.chat && S.chat.resume;
    if (!cp || S.run) return "";
    const labels = { plan: "planning", write: "writing the mod", review: "reviewing the mod", repair: "repairing the mod", done: "finishing" };
    const stage = labels[cp.stage] || "working";
    return [
      '<div class="aipp-resume">',
      "<b>Continue where it left off?</b>",
      "<p>Saved while " + esc(stage) + " · " + esc(fmtWhen(cp.updatedAt)) + ". The plan and tool results are kept; only the unfinished step is retried.</p>",
      '<div class="iact"><button type="button" class="pri" data-aipp-act="resume">Continue</button>' +
        '<button type="button" data-aipp-act="discard-resume">Discard</button></div>',
      "</div>",
    ].join("");
  }

  function attChip(a, i, interactive) {
    if (!a) return "";
    const del = interactive ? '<button type="button" class="ig-chip-x" aria-label="Remove attachment" data-aipp-act="del-att" data-i="' + i + '">×</button>' : "";
    if (a.k === "img") return '<div class="ig-chip"><img src="' + esc(a.data) + '" alt="">' + del + "</div>";
    return '<div class="ig-chip">' + esc(a.name || a.text || "file") + del + "</div>";
  }

  function detail(summary, body, open, rawSummary, key) {
    const isOpen = open || (key && S.ui.openDetails && S.ui.openDetails[key]);
    return '<details class="ix"' + (key ? ' data-aipp-detail="' + esc(key) + '"' : "") + (isOpen ? " open" : "") + "><summary>" + (rawSummary ? summary : esc(summary)) + '</summary><div class="ixb">' + body + "</div></details>";
  }

  function planHtml(plan, key) {
    if (!plan) return "";
    const li = (arr) => (arr && arr.length ? "<ul>" + arr.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>" : "");
    return detail(
      "Plan · " + (plan.goal || "implementation"),
      "<b>Steps</b>" + li(plan.steps) +
        "<b>APIs</b>" + (plan.apis && plan.apis.length ? "<ul>" + plan.apis.map((a) => "<li><code>" + esc(a.name) + "</code> — " + esc(a.why) + "</li>").join("") + "</ul>" : "<p>none listed</p>") +
        "<b>Risks</b>" + li(plan.risks) +
        (plan.openQuestions && plan.openQuestions.length ? "<b>Open questions</b>" + li(plan.openQuestions) : ""),
      false,
      false,
      key,
    );
  }

  function reviewHtml(r, key) {
    if (!r) return "";
    const badge = r.verdict === "pass" ? '<span class="ibadge ok">checked</span>'
      : r.verdict === "fix" ? '<span class="ibadge warn">issues</span>'
      : r.verdict === "unchecked" ? '<span class="ibadge">not reviewed</span>'
      : '<span class="ibadge err">review skipped</span>';
    const issues = (r.issues || []).length
      ? "<ul>" + r.issues.map((i) => "<li><span class=\"ibadge " + esc(i.severity) + '">' + esc(i.severity) + "</span> " + esc(i.message) + "</li>").join("") + "</ul>"
      : "<p>No issues found.</p>";
    const diff = r.diff ? "<p>Diff: +" + r.diff.added + " / −" + r.diff.removed + " lines" + (r.diff.sample.length ? "<pre>" + esc(r.diff.sample.join("\n")) + "</pre>" : "") + "</p>" : "";
    return detail(
      "Review " + badge + (r.fixed ? " · auto-fixed" : r.repaired ? " · repaired" : ""),
      issues + diff + (r.static ? "<p>" + r.static.stats.lines + " lines · ~" + r.static.stats.tokens + " tokens</p>" : ""),
      !!(r.issues && r.issues.length),
      true,
      key,
    );
  }

  function toolsHtml(log, key) {
    if (!log || !log.length) return "";
    const body = log
      .map((t) => "<p><b>" + esc(t.name) + "</b> " + (t.isError ? '<span class="ibadge err">error</span>' : '<span class="ibadge ok">ok</span>') + (t.ms ? " " + t.ms + "ms" : "") + "</p>" +
        "<pre>" + esc(JSON.stringify(t.args || {}, null, 2).slice(0, 900)) + "</pre><pre>" + esc(truncate(t.result, 2500)) + "</pre>")
      .join("");
    return detail("Tools used (" + log.length + ")", body, false, false, key);
  }

  function codeCard(m, id) {
    const code = m.code || "";
    if (!code) return "";
    return [
      '<div class="ig-b"><div class="ig-code">' + esc(code) + "</div>",
      '<div class="ig-act">',
      window.FL_MODS_USER ? '<button type="button" data-aipp-act="install" data-id="' + esc(id) + '">Install this mod</button>' : "",
      '<button type="button" class="s" data-aipp-act="copy" data-id="' + esc(id) + '">Copy code</button>',
      "</div>",
      '<div class="iact"><button type="button" data-aipp-act="download" data-id="' + esc(id) + '">Save .js</button>' +
      '<button type="button" data-aipp-act="improve" data-id="' + esc(id) + '">Improve</button>' +
      '<button type="button" data-aipp-act="regenerate" data-id="' + esc(id) + '">Regenerate</button></div>',
      "</div>",
    ].join("");
  }

  const igTime = (ts) => {
    const d = new Date(num(ts));
    const same = new Date().toDateString() === d.toDateString();
    return (same ? "" : d.toLocaleDateString(undefined, { day: "numeric", month: "short" }) + ", ") + d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  };

  function msgHtml(m, i, list) {
    const id = esc(m.id || "");
    const showTime = !i || !list[i - 1] || m.ts - list[i - 1].ts > 30 * 60000;
    const time = showTime ? '<div class="ig-time">' + esc(igTime(m.ts)) + "</div>" : "";
    if (m.role === "user") {
      const atts = (m.atts || []).map((a) => attChip(a, 0, false)).join("");
      return time + '<div class="ig-row me"><div class="ig-col">' + atts +
        (m.content ? '<div class="ig-b">' + esc(m.content) + "</div>" : "") +
        '<div class="iact"><button type="button" data-aipp-act="edit-msg" data-id="' + id + '">Edit</button>' +
        '<button type="button" data-aipp-act="del-msg" data-id="' + id + '">Delete</button></div>' +
        "</div></div>";
    }
    if (m.error) {
      return time + '<div class="ig-row"><img class="ig-av" src="emoji/2728.png" alt=""><div class="ig-col"><div class="ig-b ierr">' +
        esc(m.errorText || "Something went wrong.") + '</div><div class="iact"><button type="button" data-aipp-act="retry">Retry</button>' +
        (S.chat && S.chat.resume ? '<button type="button" class="pri" data-aipp-act="resume">Continue</button>' : "") +
        "</div></div></div>";
    }
    const split = m.code ? { prose: m.content || "", code: m.code } : splitAssistant(m.content || "");
    return [
      time,
      '<div class="ig-row"><img class="ig-av" src="emoji/2728.png" alt=""><div class="ig-col">',
      m.reasoning && S.cfg.nativeReasoning ? detail("Thinking", '<pre class="ig-code">' + esc(truncate(m.reasoning, 8000)) + "</pre>", false, false, id + ":think") : "",
      planHtml(m.plan, id + ":plan"),
      split.prose ? '<div class="ig-b">' + esc(split.prose) + "</div>" : "",
      codeCard({ code: split.code }, id),
      reviewHtml(m.review, id + ":review"),
      toolsHtml(m.toolLog, id + ":tools"),
      "</div></div>",
    ].join("");
  }

  function pendingHtml() {
    if (!S.run) return "";
    const labels = {
      starting: "Starting", tools: "Connecting tools", plan: "Planning",
      write: "Writing" + (S.run.stageExtra ? " · " + S.run.stageExtra : ""),
      tool: "Calling " + (S.run.stageExtra || "tool"), review: "Reviewing", repair: "Repairing",
    };
    const d = S.run.draft;
    const split = splitAssistant(d.content || "");
    const prose = d.prose || split.prose;
    const code = d.code || split.code;
    return [
      '<div class="ig-row"><img class="ig-av" src="emoji/2728.png" alt=""><div class="ig-col">',
      planHtml(d.plan, "pending:plan"),
      prose ? '<div class="ig-b">' + esc(prose) + '</div><div class="ig-b"><span class="ig-dots"><i></i><i></i><i></i></span></div>' : '<div class="ig-b"><span class="ig-dots"><i></i><i></i><i></i></span> ' + esc(labels[S.run.stage] || "Working") + "</div>",
      reviewHtml(d.review, "pending:review"),
      code ? '<div class="ig-b"><div class="ig-code">' + esc(truncate(code, 30000)) + "</div></div>" : "",
      toolsHtml(d.toolLog, "pending:tools"),
      "</div></div>",
    ].join("");
  }

  function composerPanelHtml() {
    const panel = S.ui.aiPanel;
    if (panel === "theme") {
      return '<div class="ig-panel">' +
        Object.entries(IG_THEMES).map(([k, t]) => '<button type="button" class="ig-sw' + (k === themeName() ? " on" : "") + '" data-aipp-act="aithm" data-theme="' + k + '"><i style="background:linear-gradient(135deg,' + t[1] + " 50%," + t[7] + ' 50%)"></i>' + esc(t[0]) + "</button>").join("") +
        [{ id: "", name: "No wallpaper" }, ...wallpaperList()].map((w) => '<button type="button" class="ig-sw' + (w.id === S.ui.aiWp ? " on" : "") + '" data-aipp-act="aiwp" data-wp="' + esc(w.id) + '"><i style="' + (w.id ? "background:url(" + esc(w.src || "") + ") center/cover" : "background:transparent") + '"></i>' + esc(w.name) + "</button>").join("") +
        "</div>";
    }
    if (panel === "emoji") {
      return '<div class="ig-panel">' + EMOJIS.map((e) => '<button type="button" data-aipp-act="aiemo">' + e + "</button>").join("") + "</div>";
    }
    if (panel === "sticker") {
      return '<div class="ig-panel">' + STICKERS.map((c) => {
        let label = "Sticker";
        try {
          label = String.fromCodePoint(...c.split("-").map((h) => parseInt(h, 16)));
        } catch {}
        return '<button type="button" aria-label="Send sticker ' + esc(label) + '" data-aipp-act="aistk" data-code="' + c + '"><img src="emoji/' + c + '.png" alt=""></button>';
      }).join("") + "</div>";
    }
    return "";
  }

  function composerHtml() {
    const atts = S.ui.atts || [];
    const pending = !!S.run;
    const bg = wallpaperSrc(S.ui.aiWp)
      ? ' style="background:linear-gradient(' + (igLight() ? "rgba(255,255,255,.6),rgba(255,255,255,.6)" : "rgba(0,0,0,.4),rgba(0,0,0,.4)") + '),url(' + esc(wallpaperSrc(S.ui.aiWp)) + ') center/cover"'
      : "";
    return [
      '<div class="ig-bar" style="' + igVars() + '"' + bg + ">",
      atts.length ? '<div class="ig-chips">' + atts.map((a, i) => attChip(a, i, true)).join("") + "</div>" : "",
      '<div class="ig-chips">' + QUICK_PROMPTS.map((q) => '<button type="button" class="ig-chip quick" data-aipp-act="quick">' + esc(q) + "</button>").join("") + "</div>",
      composerPanelHtml(),
      '<div class="ig-pill">',
      '<button type="button" data-aipp-act="ig-emoji" aria-label="Emoji">' + IG_ICON.smile + "</button>",
      '<textarea id="aippIn" rows="1" placeholder="Message..." enterkeyhint="send">' + esc(S.ui.draftText || "") + "</textarea>",
      '<button type="button" data-aipp-act="attach-file" aria-label="Attach file">' + IG_ICON.clip + "</button>",
      '<button type="button" data-aipp-act="attach-img" aria-label="Photo">' + IG_ICON.img + "</button>",
      '<button type="button" data-aipp-act="ig-sticker" aria-label="Stickers">' + IG_ICON.sticker + "</button>",
      pending
        ? '<button type="button" data-aipp-act="stop" aria-label="Stop">■</button>'
        : '<button type="button" class="go" data-aipp-act="send" aria-label="Send">' + IG_ICON.send + "</button>",
      "</div></div>",
    ].join("");
  }

  function mountComposer(force) {
    if (S.view !== "chat") return;
    const host = $("aippHost");
    const sig = composerSignature();
    if (host && !force && S.ui.composerSig === sig) {
      syncComposerSpacer();
      return;
    }
    const hadFocus = !!host && host.contains(document.activeElement);
    const old = $("aippIn", host || document);
    const selStart = old && typeof old.selectionStart === "number" ? old.selectionStart : null;
    const selEnd = old && typeof old.selectionEnd === "number" ? old.selectionEnd : null;
    if (host) host.remove();
    S.ui.composerSig = sig;
    const el = document.createElement("div");
    el.id = "aippHost";
    el.className = "aipp-host";
    el.innerHTML = composerHtml();
    gameScreen().appendChild(el);
    const inp = $("aippIn", el);
    if (inp) {
      const grow = () => {
        inp.style.height = "auto";
        inp.style.height = Math.max(26, Math.min(inp.scrollHeight, 110)) + "px";
        syncComposerSpacer();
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
      if (hadFocus) {
        try {
          inp.focus();
          if (selStart != null) inp.setSelectionRange(selStart, selEnd);
        } catch {}
      }
    }
    syncComposerSpacer();
  }

  function sendFromComposer() {
    const inp = $("aippIn");
    const text = (inp && inp.value ? inp.value : S.ui.draftText || "").trim();
    const atts = (S.ui.atts || []).slice();
    if ((!text && !atts.length) || S.run) return;
    S.ui.draftText = "";
    S.ui.atts = [];
    S.ui.aiPanel = null;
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
    aippCss();
    applyTheme();
    setHead("MAKE A MOD");
    S.view = "chat";
    const chatId = S.chat ? S.chat.id : "";
    const switched = chatId !== S.ui.lastChatId;
    S.ui.lastChatId = chatId;
    const prevTop = list.scrollTop;
    const follow = switched || !S.ui.chatRendered || S.ui.chatStick;
    const msgs = S.chat ? S.chat.messages || [] : [];
    const bg = wallpaperSrc(S.ui.aiWp)
      ? ' style="background:linear-gradient(' + (igLight() ? "rgba(255,255,255,.6),rgba(255,255,255,.6)" : "rgba(0,0,0,.4),rgba(0,0,0,.4)") + '),url(' + esc(wallpaperSrc(S.ui.aiWp)) + ') center/cover"'
      : "";
    S.ui.chatRendered = true;
    const ae = document.activeElement;
    const focusKey =
      ae && list.contains(ae) && ae.dataset && ae.dataset.aippAct
        ? { act: ae.dataset.aippAct, id: ae.dataset.id || "", tab: ae.dataset.tab || "" }
        : null;
    S.ui.rendering = true;
    list.innerHTML = [
      '<div class="ig" style="' + igVars() + '">',
      headerHtml(),
      '<div id="aippStatus" role="status" aria-live="polite" class="aipp-status' + (S.ui.status ? " on" : "") + '">' + esc(S.ui.status || "") + "</div>",
      '<div class="ig-msgs"' + bg + ">" + introHtml() + msgs.map((m, i) => msgHtml(m, i, msgs)).join("") + pendingHtml() + resumeHtml() + "</div>",
      '<div id="aippSpacer" style="height:150px"></div>',
      "</div>",
    ].join("");
    openScreen();
    mountComposer();
    mountToast();
    list.scrollTop = follow ? list.scrollHeight : prevTop;
    setStatus(S.ui.status || "");
    if (focusKey) {
      const target = qsa('[data-aipp-act="' + focusKey.act + '"]', list).find(
        (el) => (el.dataset.id || "") === focusKey.id && (el.dataset.tab || "") === focusKey.tab,
      );
      if (target) {
        try {
          target.focus({ preventScroll: true });
        } catch {}
      }
    }
    requestAnimationFrame(() => {
      S.ui.rendering = false;
    });
  }
