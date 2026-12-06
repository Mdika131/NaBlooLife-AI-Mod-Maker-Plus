/* ============================================================================
 * AI Mod Maker+ — a standalone add-on for NaBlooLife Overhaul.
 *
 * It does not edit the Workshop. It listens for the existing "Make a mod" row
 * in Workshop > Make a mod and opens this enhanced maker instead.
 *
 * Copyright (c) 2026 Mdika131. MIT licensed (this add-on only).
 * NaBlooLife and its Workshop belong to their respective authors.
 * ==========================================================================*/

(() => {
  "use strict";

  if (window.AI_MOD_MAKER_PLUS) return;

  const VERSION = "1.1.0";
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
  const DEFAULT_MAX_TOKENS = 4096;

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

  /* The exact model list the stock workshop ships with. Kept separate so it is
   * always available, even if the player renames or removes that provider. */
  const STOCK_MODELS = [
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

  const PROVIDER_PRESETS = {
    unorouter: {
      stock: true,
      name: "UnoRouter",
      type: "openai",
      base: "https://api.unorouter.com/v1",
      model: "deepseek-v4.1-flash:free",
      note: "The provider the stock Mod maker uses. Your key is yours; the built-in Workshop profile is separate.",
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
      model: "gpt-4o-mini",
      note: "Use a project key with a spending limit.",
      models: ["gpt-4o-mini", "gpt-4.1-mini", "gpt-4.1", "o4-mini"],
    },
    anthropic: {
      name: "Anthropic",
      type: "anthropic",
      base: "https://api.anthropic.com/v1",
      model: "claude-sonnet-4-5",
      note: "Browser calls need the direct-browser header, which this mod sends.",
      models: ["claude-sonnet-4-5", "claude-haiku-4-5", "claude-opus-4-1"],
    },
    google: {
      name: "Google Gemini",
      type: "google",
      base: "https://generativelanguage.googleapis.com/v1beta",
      model: "gemini-2.5-flash",
      note: "Get a key from Google AI Studio. Browser requests are allowed.",
      models: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
    },
    groq: {
      name: "Groq",
      type: "openai",
      base: "https://api.groq.com/openai/v1",
      model: "llama-3.3-70b-versatile",
      note: "Fast, generous free tier.",
      models: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "qwen/qwen3-32b"],
    },
    deepseek: {
      name: "DeepSeek",
      type: "openai",
      base: "https://api.deepseek.com/v1",
      model: "deepseek-chat",
      note: "Cheap. Use deepseek-reasoner for native reasoning.",
      models: ["deepseek-chat", "deepseek-reasoner"],
    },
    mistral: {
      name: "Mistral",
      type: "openai",
      base: "https://api.mistral.ai/v1",
      model: "mistral-large-latest",
      note: "",
      models: ["mistral-large-latest", "mistral-small-latest"],
    },
    ollama: {
      name: "Ollama (local)",
      type: "openai",
      base: "http://localhost:11434/v1",
      model: "llama3.2",
      note: "Start Ollama with OLLAMA_ORIGINS set to the game origin so the browser can call it.",
      models: ["llama3.2", "qwen3:8b", "gemma3:4b"],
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
      base: PROVIDER_PRESETS.unorouter.base,
      key: "",
      model: STOCK_MODELS[0],
      models: STOCK_MODELS.slice(),
      headers: {},
      note: "Uses the key the Workshop already ships with, read from its loaded script. Same endpoint and 15 models as the stock Make a mod.",
    };
    return {
      schema: 1,
      providerId: "unorouter",
      providers,
      model: "deepseek-v4.1-flash:free",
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
      toolsCache: Array.isArray(s.toolsCache) ? s.toolsCache : [],
    }));
    out.mode = ["fast", "plan", "deep"].includes(out.mode) ? out.mode : "deep";
    out.temperature = clamp(num(out.temperature, 0.4), 0, 2);
    out.maxTokens = clamp(num(out.maxTokens, DEFAULT_MAX_TOKENS), 256, 32000);
    out.historyTurns = clamp(num(out.historyTurns, 10), 0, 30);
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
