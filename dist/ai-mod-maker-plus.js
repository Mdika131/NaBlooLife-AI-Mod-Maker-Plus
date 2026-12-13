/* ============================================================================
 * AI Mod Maker+ — a standalone add-on for NaBlooLife Overhaul.
 *
 * It does not edit the Workshop. It listens for the existing "Make a mod" row
 * in Workshop > Make a mod and opens this enhanced maker instead.
 *
 * Copyright (c) 2026 Mdika131. Licensed under GPL-3.0-only (this add-on only).
 * NaBlooLife and its Workshop belong to their respective authors.
 * ==========================================================================*/

(() => {
  "use strict";

  if (window.AI_MOD_MAKER_PLUS) return;

  const VERSION = "1.2.5";
  const NAMESPACE = "aipp";
  const DB_NAME = "aipp-store";
  const DB_VERSION = 1;
  const LS_CONFIG = "aipp-config";
  const LS_ACTIVE = "aipp-active-chat";
  const MAX_CHATS = 40;
  const MAX_TOOL_ROUNDS = 8;
  const MAX_TOOL_CALLS = 20;
  const MAX_TOOL_RESULT = 20000;
  const MAX_MESSAGE_CHARS = 24000;
  const DEFAULT_MAX_TOKENS = 8192;

  const $ = (id, root) => {
    const r = root || document;
    if (r.getElementById) return r.getElementById(id);
    return r.querySelector ? r.querySelector("#" + id) : null;
  };
  const qs = (sel, root) => (root || document).querySelector(sel);
  const qsa = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const uid = (p) =>
    (p || "id") + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  const num = (n, fallback) => {
    const v = Number(n);
    return Number.isFinite(v) ? v : fallback == null ? 0 : fallback;
  };

  const fmtBytes = (n) => {
    n = num(n);
    if (n >= 1048576) return (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + " MB";
    if (n >= 1024) return Math.round(n / 1024) + " KB";
    return n + " B";
  };

  const fmtWhen = (ts) => {
    const d = new Date(num(ts));
    if (!Number.isFinite(d.getTime())) return "";
    const today = new Date();
    const same = d.toDateString() === today.toDateString();
    return (same ? "" : d.toLocaleDateString(undefined, { day: "numeric", month: "short" }) + ", ") +
      d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  };

  const truncate = (s, n) => {
    s = String(s == null ? "" : s);
    return s.length > n ? s.slice(0, n) + "\n… (" + (s.length - n) + " characters cut)" : s;
  };

  const safeJson = (s, fallback) => {
    if (typeof s !== "string") return fallback;
    try {
      const v = JSON.parse(s);
      return v == null ? fallback : v;
    } catch {
      return fallback;
    }
  };

  const jsonFromText = (text) => {
    if (!text) return null;
    let s = String(text).trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
    const a = s.indexOf("{");
    const b = s.lastIndexOf("}");
    if (a < 0 || b <= a) return null;
    try {
      return JSON.parse(s.slice(a, b + 1));
    } catch {
      return null;
    }
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const copyText = async (text) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    try {
      const t = document.createElement("textarea");
      t.value = text;
      t.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
      document.body.append(t);
      t.select();
      const ok = document.execCommand("copy");
      t.remove();
      return ok;
    } catch {
      return false;
    }
  };

  const downloadText = (name, text, type) => {
    const blob = new Blob([text], { type: type || "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.style.display = "none";
    document.body.append(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 1200);
  };

  const lsGet = (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  };
  const lsSet = (k, v) => {
    try {
      v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
    } catch {}
  };

  const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);

  const deepClone = (v) => {
    try {
      return structuredClone(v);
    } catch {
      return JSON.parse(JSON.stringify(v));
    }
  };

  const mdSafe = (s) => esc(s).replace(/\n/g, "<br>");

  const host = () => {
    try {
      return typeof location !== "undefined" ? location.origin : "the game";
    } catch {
      return "the game";
    }
  };

  const nowIso = () => new Date().toISOString();

  /* ------------------------------------------------------------------ config */

  /* The exact model lists the stock workshop ships with. Kept separate so they
   * are always available, even if the player renames or removes that provider.
   * UnoRouter ids are plain; LiteRouter ids carry the game's "l:" prefix. */
  const STOCK_MODELS_U = [
    "deepseek-v4.1-flash:free",
    "gemini-3.6-flash:free",
    "gemini-3.5-flash-lite:free",
    "gemini-3.1-flash-lite:free",
    "glm-4.5-flash:free",
    "gpt-6:free",
    "gemma-4-31b:free",
    "gemma-4-26b:free",
    "gemma-4-26b-a4b-it-chimerax:free",
    "gemma-4-26b-a4b-it-darksoul:free",
    "gemma-4-26b-a4b-it-luminous:free",
    "gemma-4-26b-a4b-it-meromero:free",
    "gemma-4-26b-a4b-it-moonlight:free",
    "xing4.0-29b-a4b:free",
    "allam-2-7b:free",
  ];
  const STOCK_MODELS_L = [
    "l:deepseek-flash-cheap:free",
    "l:deepseek-flash:free",
    "l:deepseek-v3.1:free",
    "l:deepseek-v3.2:free",
    "l:deepseek-v4-flash-0731-cheap:free",
    "l:deepseek-v4-flash-0731:free",
    "l:deepseek-v4-flash-cheap:free",
    "l:deepseek-v4-flash:free",
    "l:deepseek-v4.1-flash-1017:free",
    "l:deepseek-v4.1-flash-cheap:free",
    "l:deepseek-v4.1-flash:free",
    "l:glm-5.1-cheap:free",
    "l:glm-5.2-cheap:free",
    "l:glm-5.3-flash-cheap:free",
    "l:glm-5.3-flash:free",
    "l:hy4-flash:free",
    "l:kimi-k2.6-cheap:free",
    "l:kimi-k2.7-code-cheap:free",
    "l:llama-3.3-70b-instruct:free",
    "l:magistral-small:free",
    "l:minimax-m2.5:free",
    "l:minimax-m2.7:free",
    "l:minimax-m2:free",
    "l:minimax-m3.1-flash:free",
    "l:ministral-3-14b-instruct:free",
    "l:ministral-3-8b-instruct:free",
    "l:ministral-3b-2512:free",
    "l:mistral-large-3:free",
    "l:muse-spark-1.2-contributor:free",
    "l:mythomax-l2-13b:free",
    "l:openai-gpt-oss-20b:free",
    "l:openai-gpt-oss-safeguard-20b:free",
    "l:qwen3-32b:free",
    "l:qwen3-coder-30b-a3b-instruct:free",
    "l:qwen3-coder-next:free",
    "l:qwen3-next-80b-a3b-instruct:free",
  ];
    const STOCK_MODELS = STOCK_MODELS_L.slice();
  /* The stock maker now defaults to LiteRouter. Keep the same first choice. */
  const STOCK_DEFAULT_MODEL = "l:deepseek-v4.1-flash:free";
  const isLiteStockModel = (m) => String(m || "").startsWith("l:");

  const PROVIDER_PRESETS = {
    unorouter: {
      stock: true,
      name: "UnoRouter",
      type: "openai",
      base: "https://api.unorouter.com/v1",
      model: "",
      note: "The provider the stock Mod maker uses. Your key is yours; the built-in Workshop profile is separate.",
      models: [],
    },
    literouter: {
      stock: true,
      name: "LiteRouter",
      type: "openai",
      base: "https://api.literouter.com/v1",
      model: "",
      note: "The second router the stock Mod maker uses (its ids start with l:). Your key is yours; the built-in Workshop profile is separate.",
      models: [],
    },
    openrouter: {
      name: "OpenRouter",
      type: "openai",
      base: "https://openrouter.ai/api/v1",
      model: "",
      note: "Hundreds of models, many with :free. Create a key at openrouter.ai/keys.",
      models: [],
    },
    openai: {
      name: "OpenAI",
      type: "openai",
      base: "https://api.openai.com/v1",
      model: "",
      note: "Use a project key with a spending limit.",
      models: [],
    },
    anthropic: {
      name: "Anthropic",
      type: "anthropic",
      base: "https://api.anthropic.com/v1",
      model: "",
      note: "Browser calls need the direct-browser header, which this mod sends.",
      models: [],
    },
    google: {
      name: "Google Gemini",
      type: "google",
      base: "https://generativelanguage.googleapis.com/v1beta",
      model: "",
      note: "Get a key from Google AI Studio. Browser requests are allowed.",
      models: [],
    },
    groq: {
      name: "Groq",
      type: "openai",
      base: "https://api.groq.com/openai/v1",
      model: "",
      note: "Fast, generous free tier.",
      models: [],
    },
    deepseek: {
      name: "DeepSeek",
      type: "openai",
      base: "https://api.deepseek.com/v1",
      model: "",
      note: "Cheap models; pick a reasoning model if you want native reasoning.",
      models: [],
    },
    mistral: {
      name: "Mistral",
      type: "openai",
      base: "https://api.mistral.ai/v1",
      model: "",
      note: "",
      models: [],
    },
    ollama: {
      name: "Ollama (local)",
      type: "openai",
      base: "http://localhost:11434/v1",
      model: "",
      note: "Start Ollama with OLLAMA_ORIGINS set to the game origin so the browser can call it.",
      models: [],
    },
    lmstudio: {
      name: "LM Studio (local)",
      type: "openai",
      base: "http://localhost:1234/v1",
      model: "",
      note: "Enable the local server and CORS in LM Studio.",
      models: [],
    },
    custom: {
      name: "Custom (OpenAI-compatible)",
      type: "openai",
      base: "",
      model: "",
      note: "Any /chat/completions endpoint that allows browser requests.",
      models: [],
    },
  };

  function defaultConfig() {
    const providers = {};
    for (const [id, p] of Object.entries(PROVIDER_PRESETS)) {
      providers[id] = {
        id,
        name: p.name,
        label: p.name,
        stock: !!p.stock,
        custom: false,
        type: p.type,
        base: p.base,
        key: "",
        model: p.model,
        models: p.models.slice(),
        modelMeta: {},
        headers: {},
        note: p.note,
      };
    }
    providers["stock-workshop"] = {
      id: "stock-workshop",
      name: "Workshop stock models",
      label: "Workshop stock",
      stock: true,
      stockKey: true,
      custom: false,
      type: "openai",
      base: PROVIDER_PRESETS.literouter.base,
      key: "",
      model: STOCK_DEFAULT_MODEL,
      models: STOCK_MODELS.slice(),
      stockKeys: { unorouter: "", literouter: "" },
      headers: {},
      note: "Uses the keys the Workshop already ships with, read from its loaded script. LiteRouter is the default. UnoRouter stock is disabled by its owner, so only LiteRouter stock models are offered.",
    };
    return {
      schema: 1,
      providerId: "stock-workshop",
      providers,
      model: STOCK_DEFAULT_MODEL,
      systemPromptPreset: "balanced",
      systemPrompt: "",
      customPrompts: [],
      appendApi: true,
      mode: "deep",
      nativeReasoning: false,
      reasoningEffort: "medium",
      temperature: 0.4,
      maxTokens: DEFAULT_MAX_TOKENS,
      historyTurns: 10,
      contextTokens: 32000,
      localApprovedTools: [],
      stream: true,
      localTools: true,
      autoApproveTools: false,
      mcpServers: [],
      rememberKeys: true,
      theme: "auto",
      maxChats: MAX_CHATS,
      migratedLegacy: false,
      seenIntro: false,
    };
  }

  function mergeConfig(saved) {
    const base = defaultConfig();
    if (!isObj(saved)) return base;
    const out = { ...base, ...saved };
    out.providers = { ...base.providers };
    if (isObj(saved.providers)) {
      for (const [id, p] of Object.entries(saved.providers)) {
        if (!isObj(p)) continue;
        out.providers[id] = { ...(out.providers[id] || { id, name: id, label: id, stock: false, custom: false, type: "openai", base: "", key: "", model: "", models: [], headers: {} }), ...p };
        if (!isObj(out.providers[id].headers)) out.providers[id].headers = {};
        if (!Array.isArray(out.providers[id].models)) out.providers[id].models = [];
        if (!isObj(out.providers[id].modelMeta)) out.providers[id].modelMeta = {};
      }
    }
    if (!Array.isArray(out.customPrompts)) out.customPrompts = [];
    out.customPrompts = out.customPrompts.filter(isObj).map((p) => ({ id: p.id || uid("pr"), name: String(p.name || "Custom").slice(0, 40), text: String(p.text || "") }));
    if (!Array.isArray(out.mcpServers)) out.mcpServers = [];
    out.mcpServers = out.mcpServers.filter(isObj).map((s) => ({
      id: s.id || uid("mcp"),
      name: String(s.name || "MCP server").slice(0, 60),
      url: String(s.url || ""),
      token: String(s.token || ""),
      headers: isObj(s.headers) ? s.headers : {},
      enabled: s.enabled !== false,
      autoApprove: !!s.autoApprove,
      allowedTools: Array.isArray(s.allowedTools) ? s.allowedTools.map(String) : [],
      approvedTools: Array.isArray(s.approvedTools) ? s.approvedTools.map(String) : [],
      toolsCache: Array.isArray(s.toolsCache) ? s.toolsCache : [],
    }));
    out.mode = ["fast", "plan", "deep"].includes(out.mode) ? out.mode : "deep";
    out.temperature = clamp(num(out.temperature, 0.4), 0, 2);
    out.maxTokens = clamp(num(out.maxTokens, DEFAULT_MAX_TOKENS), 256, 32000);
    out.historyTurns = clamp(num(out.historyTurns, 10), 0, 30);
    out.contextTokens = clamp(num(out.contextTokens, 32000), 4000, 200000);
    if (!Array.isArray(out.localApprovedTools)) out.localApprovedTools = [];
    out.localApprovedTools = out.localApprovedTools.map(String);
    out.maxChats = clamp(num(out.maxChats, MAX_CHATS), 5, 200);
    out.providerId = out.providers[out.providerId] ? out.providerId : "custom";
    return out;
  }

  const providerLabel = (p) => (p && (p.label || p.name)) || "Provider";
  const isStockModel = (m) => STOCK_MODELS.includes(String(m || ""));

  /* Chat-only. Vision / image-to-text models stay available; pure image
   * generators are filtered out of every model list. */
  const IMAGE_GEN_RE = /(dall[-_]?e|gpt[-_]?image|image[-_]?gen|image[-_]?to[-_]?image|txt2img|text[-_]?to[-_]?image|imagen|flux|stable[-_]?diffusion|(^|[-_\/])sd[-_]?\d|midjourney|dreamshaper|playground[-_]?image|grok[-_]?image|image generation)/i;
  const isChatModel = (m) => !IMAGE_GEN_RE.test(String(m || ""));

  /* Several profiles can share one preset: two OpenRouter keys, a work key
   * and a personal key, or a local Ollama endpoint next to the stock one. */
  function addProviderProfile(presetId, name) {
    const base = PROVIDER_PRESETS[presetId] || PROVIDER_PRESETS.custom;
    const id = uid("prov");
    const count = Object.keys(S.cfg.providers).filter((k) => k === presetId || k.startsWith(presetId + "-")).length;
    const label = String(name || "").trim() || (base.name + (count ? " " + (count + 1) : ""));
    S.cfg.providers[id] = {
      id,
      name: label,
      label,
      stock: !!base.stock,
      custom: true,
      type: base.type,
      base: base.base,
      key: "",
      model: base.model,
      models: base.models.slice(),
      modelMeta: {},
      headers: {},
      note: base.note,
    };
    S.cfg.providerId = id;
    if (S.chat) {
      S.chat.providerId = id;
      S.chat.model = base.model;
    }
    return S.cfg.providers[id];
  }

  function removeProviderProfile(id) {
    const ids = Object.keys(S.cfg.providers);
    if (!S.cfg.providers[id] || S.cfg.providers[id].stockKey) return false;
    if (ids.length <= 1) return false;
    delete S.cfg.providers[id];
    if (S.cfg.providerId === id) S.cfg.providerId = ids.find((x) => x !== id) || Object.keys(S.cfg.providers)[0];
    if (S.chat && S.chat.providerId === id) {
      S.chat.providerId = S.cfg.providerId;
      S.chat.model = (S.cfg.providers[S.cfg.providerId] || {}).model || "";
    }
    return true;
  }

  function renameProviderProfile(id, name) {
    const p = S.cfg.providers[id];
    if (!p || p.stockKey || !String(name || "").trim()) return false;
    p.label = String(name).trim().slice(0, 40);
    p.name = p.label;
    return true;
  }

  const S = {
    cfg: null,
    db: null,
    dbOk: false,
    ready: false,
    bootPromise: null,
    view: "chat",
    chat: null,
    chats: [],
    run: null,
    streamTick: 0,
    lastRenderedAt: 0,
    ui: {
      draftText: "",
      atts: [],
      aiPanel: null,
      aiWp: "",
      composerSig: "",
      openDetails: {},
      chatStick: true,
      chatRendered: false,
      rendering: false,
      lastChatId: "",
      tab: "provider",
      newPreset: "openrouter",
      modelSheet: false,
      mcpEdit: null,
      showKey: false,
      showAdvanced: false,
      promptDraft: null,
      promptDirty: false,
      chatFilter: "",
      modelFilter: "",
      status: "",
      importing: false,
      activePreset: "",
    },
    mcp: new Map(),
    modal: null,
    composerObserver: null,
    hooked: false,
    openedAt: 0,
  };

  const cfg = () => S.cfg;
  const provider = () => (S.cfg && S.cfg.providers[S.cfg.providerId]) || null;
  const chatModel = () => (S.chat && S.chat.model) || (provider() && provider().model) || "";
  const chatProviderId = () => (S.chat && S.chat.providerId) || (S.cfg && S.cfg.providerId) || "custom";

  const toast = (title, text, sticky) => {
    try {
      if (typeof notice === "function") return notice(title, text, null, !!sticky);
    } catch {}
    S.ui.status = String(title || "") + (text ? " — " + text : "");
    const el = $("aippToast");
    if (!el) return;
    el.textContent = S.ui.status;
    el.classList.add("show");
    setTimeout(() => el.classList.remove("show"), 4200);
  };

  const sfx = (name) => {
    try {
      if (typeof play === "function") play(name || "choice");
    } catch {}
  };

  const setStatus = (text) => {
    S.ui.status = text || "";
    const el = $("aippStatus");
    if (el) {
      el.textContent = S.ui.status;
      el.classList.toggle("on", !!S.ui.status);
    }
  };

  // Filled in by later parts; declared here so the parts read in one scope.
  let DEFAULT_SYSTEM = "";
  let API_CHEATSHEET = "";
  const PROMPT_PRESETS = [];

  /* ------------------------------------------------------------------ exports */
  // Exposed for debugging and for the test harness. No game code needs it.
  window.AI_MOD_MAKER_PLUS = {
    version: VERSION,
    open: () => openPlus(),
    state: S,
    internals: {},
  };

  /* ==========================================================================
   * Storage — IndexedDB for keys and chats, localStorage only for tiny flags.
   * Keys never leave this device except in the request to the provider chosen
   * in Settings. There is no server in this mod.
   * ========================================================================*/

  const LS_CHATS = "aipp-chats-fallback";

  function openDb() {
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
          if (!db.objectStoreNames.contains("chats")) db.createObjectStore("chats", { keyPath: "id" });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  function idb(mode, store, fn) {
    if (!S.db) return Promise.resolve(null);
    return new Promise((resolve) => {
      let settled = false;
      const done = (v) => {
        if (!settled) {
          settled = true;
          resolve(v);
        }
      };
      try {
        const tx = S.db.transaction(store, mode);
        const rq = fn(tx.objectStore(store));
        tx.oncomplete = () => done(rq && "result" in rq ? rq.result : null);
        tx.onerror = tx.onabort = () => done(null);
        setTimeout(() => done(rq && "result" in rq ? rq.result : null), 2500);
      } catch {
        done(null);
      }
    });
  }

  const dbGet = (store, key) => idb("readonly", store, (os) => os.get(key));
  const dbPut = (store, val, key) => (key === undefined ? idb("readwrite", store, (os) => os.put(val)) : idb("readwrite", store, (os) => os.put(val, key)));
  const dbDel = (store, key) => idb("readwrite", store, (os) => os.delete(key));
  const dbAll = (store) => idb("readonly", store, (os) => os.getAll());

  function fallbackChats() {
    return Array.isArray(safeJson(lsGet(LS_CHATS), [])) ? safeJson(lsGet(LS_CHATS), []) : [];
  }
  function fallbackSaveChats(list) {
    try {
      localStorage.setItem(LS_CHATS, JSON.stringify(list));
      return true;
    } catch {
      return false;
    }
  }

  const SECRET_HEADER = /^(?:authorization|proxy-authorization|x-api-key|api-key|apikey|x-auth-token|authentication|x-goog-api-key)$/i;
  function cleanHeaders(h) {
    if (!isObj(h)) return {};
    const out = {};
    for (const [k, v] of Object.entries(h)) {
      if (SECRET_HEADER.test(k) || /^Bearer\s+/i.test(String(v || ""))) continue;
      out[k] = v;
    }
    return out;
  }

  function stripSecrets(c, keepUserKeys, forExport) {
    const copy = deepClone(c);
    for (const p of Object.values(copy.providers || {})) {
      if (p.stockKey || !keepUserKeys) p.key = "";
      if (p.stockKey) p.stockKeys = {};
      // Headers are kept locally (a gateway may need an auth header) but must
      // never go into a file advertised as "no keys".
      if (forExport) p.headers = cleanHeaders(p.headers);
    }
    for (const s of copy.mcpServers || []) {
      if (!keepUserKeys) s.token = "";
      if (forExport) s.headers = cleanHeaders(s.headers);
    }
    return copy;
  }

  async function loadConfig() {
    let saved = await dbGet("kv", "config");
    if (!saved) saved = safeJson(lsGet(LS_CONFIG), null);
    S.cfg = mergeConfig(saved);
    const stockProfile = S.cfg.providers["stock-workshop"];
    if (stockProfile) {
      stockProfile.stockKey = true;
      stockProfile.key = "";
      stockProfile.base = PROVIDER_PRESETS.literouter.base;
      stockProfile.models = STOCK_MODELS.slice();
    }
    // The stock panel remembers the model under fl-ws-ai-model. Reuse it only
    // as a starting point; its key is not copied.
    if (!saved) {
      const oldModel = lsGet("fl-ws-ai-model");
      if (oldModel) {
        if (isStockModel(oldModel)) S.cfg.providers["stock-workshop"].model = oldModel;
        const preset = isLiteStockModel(oldModel) ? "literouter" : "unorouter";
        if (S.cfg.providers[preset]) S.cfg.providers[preset].model = oldModel;
        S.cfg.model = oldModel;
        const oldTheme = lsGet("fl-ws-ai-theme");
        if (["dark", "light", "purple", "hacker", "sunset", "pink", "ocean"].includes(oldTheme)) S.cfg.theme = oldTheme;
      }
    }
    return S.cfg;
  }

  let saveConfigTimer = 0;
  async function saveConfig() {
    clearTimeout(saveConfigTimer);
    const data = stripSecrets(S.cfg, S.cfg.rememberKeys);
    if (S.dbOk) await dbPut("kv", data, "config");
    else lsSet(LS_CONFIG, JSON.stringify(data));
  }
  function saveConfigSoon() {
    clearTimeout(saveConfigTimer);
    saveConfigTimer = setTimeout(() => {
      saveConfig().catch(() => {});
    }, 350);
  }

  async function listChats() {
    let list = [];
    if (S.dbOk) list = (await dbAll("chats")) || [];
    else list = fallbackChats();
    list = list.filter((c) => c && c.id && Array.isArray(c.messages));
    list.sort((a, b) => num(b.updatedAt) - num(a.updatedAt));
    S.chats = list;
    return list;
  }

  async function saveChat(chat) {
    if (!chat || !chat.id) return false;
    chat.updatedAt = Date.now();
    if (S.dbOk) await dbPut("chats", chat);
    else {
      const list = fallbackChats().filter((c) => c.id !== chat.id);
      list.push(chat);
      const keep = clamp(num(S.cfg && S.cfg.maxChats, MAX_CHATS), 5, 200);
      if (!fallbackSaveChats(list.slice(-keep))) {
        setStatus("Storage full. Delete old chats.");
        return false;
      }
    }
    try {
      localStorage.setItem(LS_ACTIVE, chat.id);
    } catch {}
    await pruneChats();
    await listChats();
    return true;
  }

  const saveChatTimers = new Map();
  function saveChatSoon(chat) {
    const target = chat || S.chat;
    if (!target) return;
    const key = target.id || "current";
    clearTimeout(saveChatTimers.get(key));
    saveChatTimers.set(key, setTimeout(() => {
      saveChatTimers.delete(key);
      saveChat(target).catch(() => {});
    }, 350));
  }

  async function pruneChats() {
    const list = S.dbOk ? (await dbAll("chats")) || [] : fallbackChats();
    const limit = clamp(num(S.cfg.maxChats, MAX_CHATS), 5, 200);
    if (list.length <= limit) return;
    list.sort((a, b) => num(a.updatedAt) - num(b.updatedAt));
    for (const old of list.slice(0, list.length - limit)) {
      if (S.dbOk) await dbDel("chats", old.id);
      else fallbackSaveChats(fallbackChats().filter((c) => c.id !== old.id));
      if (S.chat && S.chat.id === old.id) S.chat = null;
    }
  }

  async function getChat(id) {
    if (!id) return null;
    if (S.dbOk) return (await dbGet("chats", id)) || null;
    return fallbackChats().find((c) => c.id === id) || null;
  }

  async function deleteChat(id) {
    if (S.dbOk) await dbDel("chats", id);
    else fallbackSaveChats(fallbackChats().filter((c) => c.id !== id));
    if (S.chat && S.chat.id === id) {
      S.chat = null;
      try {
        localStorage.removeItem(LS_ACTIVE);
      } catch {}
    }
    await listChats();
  }

  async function clearChats() {
    if (S.dbOk) {
      const all = await dbAll("chats");
      for (const c of all || []) await dbDel("chats", c.id);
    } else {
      fallbackSaveChats([]);
    }
    S.chat = null;
    S.chats = [];
    try {
      localStorage.removeItem(LS_ACTIVE);
    } catch {}
  }

  function newChatObject() {
    const c = S.cfg;
    return {
      id: uid("chat"),
      title: "New mod",
      titleAuto: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      providerId: c.providerId,
      model: (c.providers[c.providerId] && c.providers[c.providerId].model) || "",
      mode: c.mode,
      messages: [],
      systemPrompt: "",
    };
  }

  async function ensureChat() {
    if (S.chat) return S.chat;
    let id = null;
    try {
      id = localStorage.getItem(LS_ACTIVE);
    } catch {}
    let found = id ? await getChat(id) : null;
    if (!found) {
      const list = await listChats();
      found = list[0] || null;
    }
    if (!found) found = newChatObject();
    S.chat = found;
    return found;
  }

  async function createChat() {
    S.chat = newChatObject();
    await saveChat(S.chat);
    return S.chat;
  }

  /* The stock maker keeps its API keys in a closure. Read them from the script
   * the game already loaded, so this add-on never has to ship a key itself.
   * Both keys are scrambled with the game's own _d() routine; decode the same
   * way, in memory only. */
  function unscrambleKey(a, seed) {
    const n = a.length;
    let x = seed >>> 0;
    const r = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0), x >>> 8);
    const k = [];
    for (let i = 0; i < n; i++) k.push(r() & 255);
    const p = [];
    for (let i = 0; i < n; i++) p.push(i);
    for (let i = n - 1; i > 0; i--) {
      const j = r() % (i + 1);
      const t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    let o = "";
    for (let i = 0; i < n; i++) o += String.fromCharCode(((a[p[i]] - (i * 7 + 13)) & 255) ^ k[i]);
    return o;
  }

  function keyFromScript(text, name) {
    const re = new RegExp("\\b(?:const|let|var)\\s+" + name + "\\s*=\\s*([\\s\\S]{0,1600}?);");
    const m = re.exec(text);
    if (!m) return "";
    const rhs = m[1].trim();
    const lit = /^["']([^"']+)["']$/.exec(rhs);
    if (lit) return lit[1];
    const scr = /^[A-Za-z_$][\w$]*\(\s*\[([^\]]*)\]\s*,\s*(\d+)\s*\)$/.exec(rhs);
    if (!scr) return "";
    const arr = scr[1].split(",").map((x) => Number(x.trim())).filter((n) => Number.isFinite(n));
    if (!arr.length) return "";
    const key = unscrambleKey(arr, Number(scr[2]));
    // UnoRouter keys look like sk-…; LiteRouter ships a 64-char hex key.
    // A failed decode must not be used as a key; let the UI say "not found".
    return /^sk-[A-Za-z0-9_-]{16,}$/.test(key) || /^[0-9a-f]{64}$/i.test(key) ? key : "";
  }

  async function discoverStockKeys() {
    const out = { unorouter: "", literouter: "" };
    try {
      const s = [...document.scripts].find((x) => /scripts\/tools\/workshop\.js/i.test(x.src || ""));
      if (!s || !s.src) return out;
      const res = await fetch(s.src, { cache: "no-store" });
      if (!res.ok) return out;
      const text = await res.text();
      out.unorouter = keyFromScript(text, "AI_KEY");
      out.literouter = keyFromScript(text, "AI_KEY_L");
    } catch {}
    return out;
  }

  async function discoverStockKey() {
    const keys = await discoverStockKeys();
    return keys.unorouter || keys.literouter;
  }

  async function ensureStockProfile() {
    const p = S.cfg.providers["stock-workshop"];
    if (!p) return null;
    // Always re-read: the Workshop keys can rotate between game versions.
    const keys = await discoverStockKeys();
    p.stockKeys = { unorouter: keys.unorouter, literouter: keys.literouter };
    p.key = keys.unorouter || keys.literouter;
    const hadAnyKey = Object.values(S.cfg.providers).some((x) => x.id !== "stock-workshop" && x.key);
    if (p.key && !hadAnyKey && (S.cfg.providerId === "unorouter" || S.cfg.providerId === "literouter")) {
      S.cfg.providerId = "stock-workshop";
      if (S.chat) {
        S.chat.providerId = "stock-workshop";
        if (!S.chat.model) S.chat.model = p.model;
      }
    }
    await saveConfig();
    return p;
  }

  async function loadBoot() {
    S.db = await openDb();
    S.dbOk = !!S.db;
    if (!S.dbOk) console.warn("[aipp] IndexedDB unavailable; using localStorage fallback");
    await loadConfig();
    S.ui.aiWp = lsGet("fl-ws-ai-wp") || "";
    if (!IG_THEMES[S.cfg.theme]) S.cfg.theme = "dark";
    await ensureStockProfile();
    if (!S.cfg.migratedLegacy) {
      await migrateLegacy();
      S.cfg.migratedLegacy = true;
      await saveConfig();
    }
    await listChats();
    await ensureChat();
    S.ready = true;
    return S;
  }

  /* One-time import of the stock maker's chat. It only reads the old DB when
   * indexedDB.databases() says it exists, so a missing DB is never created. */
  async function migrateLegacy() {
    try {
      if (!indexedDB.databases) return;
      const dbs = await indexedDB.databases();
      if (!dbs || !dbs.some((d) => d.name === "fl-ws-ai")) return;
      const old = await new Promise((resolve) => {
        const req = indexedDB.open("fl-ws-ai");
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains("kv")) return resolve(null);
          try {
            const tx = db.transaction("kv", "readonly");
            const g = tx.objectStore("kv").get("chat");
            tx.oncomplete = () => {
              const val = g.result;
              db.close();
              resolve(Array.isArray(val) ? val : null);
            };
            tx.onerror = () => {
              db.close();
              resolve(null);
            };
          } catch {
            db.close();
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      });
      if (!old || !old.length) return;
      const messages = old
        .filter((m) => m && (m.role === "user" || m.role === "assistant"))
        .map((m, i) => {
          if (m.role === "user") {
            return {
              id: uid("m"),
              role: "user",
              content: String(m.content || ""),
              atts: Array.isArray(m.atts) ? m.atts : [],
              ts: num(m.ts, Date.now()) + i,
            };
          }
          const split = splitAssistant(m.content || "");
          return {
            id: uid("m"),
            role: "assistant",
            content: split.prose,
            code: split.code || "",
            toolLog: [],
            model: m.model || "",
            ts: num(m.ts, Date.now()) + i,
            imported: true,
          };
        });
      const firstUser = messages.find((m) => m.role === "user" && m.content);
      const chat = newChatObject();
      chat.title = firstUser ? String(firstUser.content).slice(0, 48) : "Imported chat";
      chat.titleAuto = false;
      chat.messages = messages;
      chat.createdAt = messages[0] ? messages[0].ts : Date.now();
      chat.importedFrom = "stock Make a mod";
      S.chat = chat;
      await saveChat(chat);
      toast("Chat imported", "Your old Make a mod conversation is now in AI Mod Maker+.", true);
    } catch (e) {
      console.warn("[aipp] legacy import skipped", e);
    }
  }

  async function exportData(includeKeys) {
    const config = stripSecrets(S.cfg, includeKeys, true);
    const chats = S.dbOk ? (await dbAll("chats")) || [] : fallbackChats();
    return { app: "AI Mod Maker+", version: VERSION, exportedAt: nowIso(), config, chats };
  }

  function sanitizeImportedChat(c) {
    if (!isObj(c) || !c.id || !Array.isArray(c.messages)) return null;
    const messages = [];
    for (const m of c.messages.slice(0, 500)) {
      if (!isObj(m) || (m.role !== "user" && m.role !== "assistant")) continue;
      const atts = [];
      for (const a of Array.isArray(m.atts) ? m.atts.slice(0, 8) : []) {
        if (!isObj(a)) continue;
        if (a.k === "img" && /^data:image\/[a-z0-9.+-]+;base64,/i.test(String(a.data || "")) && String(a.data).length <= 2500000) {
          atts.push({ k: "img", name: String(a.name || "").slice(0, 120), data: String(a.data) });
        } else if (a.k === "file") {
          atts.push({ k: "file", name: String(a.name || "file").slice(0, 120), text: String(a.text || "").slice(0, 100000) });
        } else if (a.k === "sticker") {
          atts.push({ k: "sticker", code: String(a.code || "").slice(0, 40), text: String(a.text || "").slice(0, 40) });
        }
      }
      const toolLog = (Array.isArray(m.toolLog) ? m.toolLog.slice(0, 50) : []).filter(isObj).map((t) => ({
        name: String(t.name || "").slice(0, 120),
        args: isObj(t.args) ? t.args : {},
        result: String(t.result || "").slice(0, 20000),
        isError: !!t.isError,
        ms: num(t.ms),
        ts: num(t.ts),
      }));
      messages.push({
        id: String(m.id || uid("m")).slice(0, 80),
        role: m.role,
        content: String(m.content || "").slice(0, 100000),
        code: String(m.code || "").slice(0, 200000),
        atts,
        toolLog,
        error: !!m.error,
        errorText: String(m.errorText || "").slice(0, 500),
        ts: num(m.ts),
      });
    }
    if (!messages.length) return null;
    return {
      id: String(c.id).slice(0, 80),
      title: String(c.title || "Imported chat").slice(0, 120),
      titleAuto: !!c.titleAuto,
      createdAt: num(c.createdAt),
      updatedAt: num(c.updatedAt),
      providerId: String(c.providerId || "").slice(0, 80),
      model: String(c.model || "").slice(0, 160),
      mode: ["fast", "plan", "deep"].includes(c.mode) ? c.mode : "deep",
      messages,
      resume: null,
    };
  }

  async function importData(data) {
    if (!isObj(data) || data.app !== "AI Mod Maker+") throw new Error("Not an AI Mod Maker+ export.");
    const rawSize = JSON.stringify(data).length;
    if (rawSize > 25000000) throw new Error("Import file is too large (max 25 MB).");
    if (isObj(data.config)) {
      S.cfg = mergeConfig({ ...S.cfg, ...data.config });
      await saveConfig();
    }
    if (Array.isArray(data.chats)) {
      for (const c of data.chats.slice(0, 200)) {
        const clean = sanitizeImportedChat(c);
        if (clean) await saveChat(clean);
      }
    }
    await listChats();
  }

  async function storageInfo() {
    let used = 0,
      quota = 0;
    try {
      if (navigator.storage && navigator.storage.estimate) {
        const e = await navigator.storage.estimate();
        used = e.usage || 0;
        quota = e.quota || 0;
      }
    } catch {}
    return { used, quota, engine: S.dbOk ? "IndexedDB" : "localStorage (fallback)" };
  }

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
    const keys = (p && p.stockKeys) || {};
    if (p && p.stockKey && isLiteStockModel(m)) {
      return { base: PROVIDER_PRESETS.literouter.base, key: keys.literouter || "", model: m.slice(2) };
    }
    if (p && p.stockKey) {
      return { base: PROVIDER_PRESETS.unorouter.base, key: keys.unorouter || p.key || "", model: m };
    }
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
      body.temperature = 1;
      body.max_completion_tokens = clamp(num(o.maxTokens, S.cfg.maxTokens), 256, 32000);
    } else {
      body.temperature = clamp(num(o.temperature, S.cfg.temperature), 0, 2);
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
    } else body.temperature = temperature;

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
        temperature: clamp(num(o.temperature, S.cfg.temperature), 0, 2),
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
    if (p && p.stockKey) throw new Error("The Workshop stock list is managed by the game. Pick one of its models instead.");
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
        add(t.name, { description: t.description, parameters: t.parameters }, { kind: "local", localName: t.name, label: t.name });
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
        }, { kind: "mcp", serverId: server.id, realName: tool.name, label: server.name + " · " + tool.name });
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

  async function executeTool(name, args, signal) {
    const meta = (S.toolMap && S.toolMap[name]) || null;
    if (!meta) throw new Error("Unknown tool: " + name);
    const safeArgs = isObj(args) ? args : {};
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
    const budget = clamp(num(S.cfg.contextTokens, 32000), 4000, 200000);
    const kept = [];
    let tokens = 0;
    for (let i = sliced.length - 1; i >= 0; i--) {
      const m = sliced[i];
      const shortCode = m.role === "assistant" && m.code && m !== lastCodeMsg ? 2000 : 0;
      const neutral = messageToNeutral(m, shortCode, i === lastUser);
      const est = estimateTokens(JSON.stringify(neutral)) + ((neutral.images || []).length * 1200);
      if (kept.length && tokens + est > budget) break;
      kept.unshift(neutral);
      tokens += est;
    }
    while (kept.length > 1 && kept[0].role !== "user") kept.shift();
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
        wrap.remove();
        if (S.modal && S.modal.wrap === wrap) S.modal = null;
        resolve(v);
      };
      qsa("[data-aipp-modal]", box).forEach((b) => {
        b.onclick = () => finish(buttons[+b.dataset.aippModal].value);
      });
      wrap.onclick = (ev) => {
        if (ev.target === wrap) finish(null);
      };
      S.modal = { wrap, finish };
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
    const stock = !!p.stockKey;
    const opts = Object.entries(S.cfg.providers).map(([id, x]) => {
      const label = x.stockKey ? "Workshop stock models (built-in key)" : providerLabel(x) + (x.custom ? " · custom profile" : "");
      return '<option value="' + esc(id) + '"' + (id === S.cfg.providerId ? " selected" : "") + ">" + esc(label) + "</option>";
    }).join("");
    const presetOpts = Object.entries(PROVIDER_PRESETS).map(([id, x]) => '<option value="' + esc(id) + '"' + (S.ui.newPreset === id ? " selected" : "") + ">" + esc(x.name) + "</option>").join("");
    const datalist = [...new Set(p.stockKey ? STOCK_MODELS : (p.models || []))].filter(isChatModel).map((m) => "<option value=\"" + esc(m) + "\"></option>").join("");
    const out = [
      '<div class="aipp-card">',
      '<label class="aipp-field"><span>Provider profile</span><select class="aipp-select" data-aipp-change="provider">' + opts + "</select></label>",
      '<p class="aipp-hint">' + esc(p.note || "Bring your own key; it stays in this browser.") + " " + esc(p.type) + "</p>",
    ];
    if (stock) {
      const keys = p.stockKeys || {};
      const got = [keys.literouter ? "LiteRouter" : ""].filter(Boolean);
      out.push('<p class="aipp-hint"><span class="ibadge ok">built-in key</span> ' + (got.length ? "Loaded from the Workshop: " + got.join(" + ") + ". Hidden and read-only. UnoRouter stock is disabled by its owner." : "Not found — open Workshop in the game, then reopen this screen.") + "</p>");
      out.push('<div class="aipp-act"><button type="button" class="aipp-btn" data-aipp-act="refresh-stock-key">Refresh stock keys</button></div>');
    } else {
      out.push('<div class="aipp-act"><button type="button" class="aipp-btn" data-aipp-act="rename-provider">Rename</button>' +
        '<button type="button" class="aipp-btn danger" data-aipp-act="remove-provider">Remove</button></div>');
    }
    out.push(
      "<details class=\"aipp-detail\"><summary>Add another provider profile</summary><div class=\"aipp-detail-body\">" +
      '<label class="aipp-field"><span>Start from</span><select class="aipp-select" data-aipp-change="newPreset">' + presetOpts + "</select></label>" +
      '<div class="aipp-act"><button type="button" class="aipp-btn primary" data-aipp-act="add-provider">Add provider</button></div>' +
      '<p class="aipp-hint">Each profile has its own key, model and endpoint. The Workshop stock profile stays separate and read-only.</p>' +
      "</div></details>",
    );
    if (stock) {
      out.push('<label class="aipp-field"><span>LiteRouter endpoint (default, managed by the game)</span><input class="aipp-input" value="' + esc(PROVIDER_PRESETS.literouter.base) + '" disabled></label>');
      out.push('<p class="aipp-hint">The LiteRouter key and endpoint are taken from the Workshop script and cannot be edited or revealed here. UnoRouter stock models are disabled by their owner.</p>');
    } else {
      out.push('<label class="aipp-field"><span>Base URL</span><input class="aipp-input" data-aipp-field="base" value="' + esc(p.base) + '" spellcheck="false" autocomplete="off"></label>');
      out.push('<label class="aipp-field"><span>API key <span style="opacity:.7">(stored locally, never shown again)</span></span>' +
        '<input class="aipp-input" data-aipp-field="key" type="password" value="' + esc(p.key) + '" autocomplete="off" spellcheck="false"></label>');
    }
    out.push('<label class="aipp-field"><span>Model</span><input class="aipp-input" data-aipp-field="model" list="aippModels" value="' + esc(p.model) + '" spellcheck="false" autocomplete="off"></label>');
    out.push('<datalist id="aippModels">' + datalist + "</datalist>");
    out.push('<div class="aipp-act"><button type="button" class="aipp-btn" data-aipp-act="models">Browse models</button></div>');
    if (!stock) {
      out.push('<p class="aipp-hint">No model list is bundled. Add the key, press <b>Fetch models</b>, then pick one.</p>');
      out.push('<div class="aipp-act"><button type="button" class="aipp-btn" data-aipp-act="fetch-models">Fetch models</button><button type="button" class="aipp-btn" data-aipp-act="test-provider">Test connection</button></div>');
      out.push("<details class=\"aipp-detail\"><summary>Advanced headers (JSON)</summary><div class=\"aipp-detail-body\">" +
        '<textarea class="aipp-area" data-aipp-field="headers" spellcheck="false">' + esc(JSON.stringify(p.headers || {}, null, 2)) + "</textarea>" +
        '<p class="aipp-hint">Extra headers for this provider or MCP-style gateway. Saved locally.</p></div></details>');
      out.push('<p class="aipp-hint">Keys are stored in IndexedDB, not encrypted. Use a key you can revoke.</p>');
    }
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
    const stockL = p.stockKey ? STOCK_MODELS_L.filter((m) => match(m) && isChatModel(m)) : [];
    const stockU = []; // UnoRouter stock is disabled by its owner (key rejected); LiteRouter stock remains.
    const stockCount = stockL.length + stockU.length;
    const own = (p.models || []).filter((m) => !isStockModel(m) && match(m) && isChatModel(m));
    const row = (m, badge) =>
      '<div class="aipp-listrow" data-aipp-act="model-pick" data-model="' + esc(m) + '"><div class="t"><b>' + esc(m) + "</b><small>" + esc(badge) + "</small></div></div>";
    const profiles = Object.entries(S.cfg.providers).map(([id, x]) => '<option value="' + esc(id) + '"' + (id === S.cfg.providerId ? " selected" : "") + ">" + esc(x.stockKey ? "Workshop stock models (built-in key)" : providerLabel(x)) + "</option>").join("");
    const list = gameList();
    if (!list) return;
    list.innerHTML = [
      '<div class="aipp-card"><b>Provider</b><select class="aipp-select" data-aipp-change="provider">' + profiles + "</select>" +
      '<p class="aipp-hint">' + esc(providerLabel(p)) + " · " + esc(p.type) + (p.stockKey ? ". Models and keys come from the Workshop; they are read-only here." : ". Only this provider's own models are listed.") + "</p></div>",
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
      "use-stock-key": safe(async () => {
        const p = await ensureStockProfile();
        const keys = (p && p.stockKeys) || {};
        if (!p || !(keys.literouter || keys.unorouter)) return toast("Stock key", "Could not read the keys from the Workshop script. Open the Workshop in the game first.", true);
        S.cfg.providerId = p.id;
        if (S.chat) {
          S.chat.providerId = p.id;
          if (!isStockModel(chatModel())) S.chat.model = p.model;
        }
        S.ui.status = "";
        await saveConfig();
        if (S.chat) await saveChat(S.chat);
        renderChat();
        toast("Workshop stock", "Using the Workshop's built-in keys and stock models.");
      }),
      "refresh-stock-key": safe(async () => {
        const p = await ensureStockProfile();
        const keys = (p && p.stockKeys) || {};
        const got = [keys.literouter ? "LiteRouter" : "", keys.unorouter ? "UnoRouter" : ""].filter(Boolean);
        toast("Stock key", got.length ? "Loaded from the Workshop script: " + got.join(" + ") + "." : "Not found in the loaded Workshop script.");
        renderSettings();
      }),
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

  function installRowHook() {
    if (S.hooked) return;
    S.hooked = true;
    // Workshop's own row has a plain onclick. A capture listener on document
    // runs first and stops it, so the workshop file never needs to be edited.
    document.addEventListener(
      "click",
      (e) => {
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
        openPlus();
      },
      true,
    );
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

  /* ==========================================================================
   * Boot — wait for the game UI, hook the existing Workshop row, nothing more.
   * ========================================================================*/

  async function openPlus() {
    if (!S.ready) await loadBoot();
    aippCss();
    wireDelegates();
    installNavObserver();
    await ensureChat();
    S.openedAt = Date.now();
    S.view = "chat";
    renderChat();
    // Tool servers connect in the background; a failed one must not block chat.
    mcpConnectEnabled().then(() => {
      if (S.view === "chat") renderChat();
    });
  }

  function boot() {
    const list = gameList();
    if (!list || !gameTitle() || !gameScreen()) return setTimeout(boot, 80);
    try {
      aippCss();
      wireDelegates();
      installRowHook();
      installNavObserver();
      console.log("[aipp] AI Mod Maker+ " + VERSION + " ready (hooked Workshop > Make a mod)");
    } catch (e) {
      console.warn("[aipp] boot failed", e);
    }
  }

  Object.assign(window.AI_MOD_MAKER_PLUS.internals, {
    LOCAL_TOOLS,
    executeTool,
    liveCodeApi,
    extractCode,
    splitAssistant,
    normalizeFences,
    codeBlocks,
    findBareIife,
    recoverCode,
    continueCode,
    completeCode,
    rewriteForRequest,
    isCompleteCode,
    matchesRequest,
    requestTerms,
    hitOutputLimit,
    validateMod,
    syntaxCheck,
    stripSecrets,
    messageToNeutral,
    buildHistory,
    summarizeDiff,
    jsonFromText,
    buildSystemPrompt,
    toOpenAIMessages,
    toAnthropicMessages,
    toGoogleMessages,
    readSse,
    allToolDefs,
    defaultConfig,
    mergeConfig,
    discoverStockKey,
    discoverStockKeys,
    resolveModel,
    modelCapability,
    isRetryableError,
    sanitizeImportedChat,
    sandboxSmokeTest,
    buildHistorySafe,
    keyFromScript,
    unscrambleKey,
    stockRoute,
    ensureStockProfile,
    PROVIDER_PRESETS,
    STOCK_MODELS,
    STOCK_MODELS_U,
    STOCK_MODELS_L,
    STOCK_DEFAULT_MODEL,
    isLiteStockModel,
    addProviderProfile,
    removeProviderProfile,
    renameProviderProfile,
    providerLabel,
    isStockModel,
    isChatModel,
    IMAGE_GEN_RE,
    PROMPT_PRESETS,
    open: openPlus,
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
