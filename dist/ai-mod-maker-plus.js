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

  const VERSION = "1.0.0";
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

  const PROVIDER_PRESETS = {
    unorouter: {
      name: "UnoRouter",
      type: "openai",
      base: "https://api.unorouter.com/v1",
      model: "deepseek-v4.1-flash:free",
      note: "The provider the stock Mod maker uses. Free models need :free in the model id.",
      models: [
        "deepseek-v4.1-flash:free",
        "gemini-3.6-flash:free",
        "gemini-3.5-flash-lite:free",
        "gemini-3.1-flash-lite:free",
        "glm-4.5-flash:free",
        "gpt-6:free",
        "gemma-4-31b:free",
        "gemma-4-26b:free",
        "xing4.0-29b-a4b:free",
        "allam-2-7b:free",
      ],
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
        type: p.type,
        base: p.base,
        key: "",
        model: p.model,
        models: p.models.slice(),
        headers: {},
        note: p.note,
      };
    }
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
        out.providers[id] = { ...(out.providers[id] || { id, name: id, type: "openai", base: "", key: "", model: "", models: [], headers: {} }), ...p };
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
      tab: "provider",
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

  function stripSecrets(c) {
    const copy = deepClone(c);
    for (const p of Object.values(copy.providers || {})) p.key = "";
    for (const s of copy.mcpServers || []) s.token = "";
    return copy;
  }

  async function loadConfig() {
    let saved = await dbGet("kv", "config");
    if (!saved) saved = safeJson(lsGet(LS_CONFIG), null);
    S.cfg = mergeConfig(saved);
    // The stock panel remembers the model under fl-ws-ai-model. Reuse it only
    // as a starting point; its key is not copied.
    if (!saved) {
      const oldModel = lsGet("fl-ws-ai-model");
      if (oldModel) {
        S.cfg.providers.unorouter.model = oldModel;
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
    const data = S.cfg.rememberKeys ? S.cfg : stripSecrets(S.cfg);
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
      if (!fallbackSaveChats(list.slice(-20))) {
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

  let saveChatTimer = 0;
  function saveChatSoon(chat) {
    clearTimeout(saveChatTimer);
    saveChatTimer = setTimeout(() => {
      if (S.chat) saveChat(S.chat).catch(() => {});
    }, 350);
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

  async function loadBoot() {
    S.db = await openDb();
    S.dbOk = !!S.db;
    if (!S.dbOk) console.warn("[aipp] IndexedDB unavailable; using localStorage fallback");
    await loadConfig();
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
    const config = includeKeys ? deepClone(S.cfg) : stripSecrets(S.cfg);
    const chats = S.dbOk ? (await dbAll("chats")) || [] : fallbackChats();
    return { app: "AI Mod Maker+", version: VERSION, exportedAt: nowIso(), config, chats };
  }

  async function importData(data) {
    if (!isObj(data) || data.app !== "AI Mod Maker+") throw new Error("Not an AI Mod Maker+ export.");
    if (isObj(data.config)) {
      S.cfg = mergeConfig({ ...S.cfg, ...data.config });
      await saveConfig();
    }
    if (Array.isArray(data.chats)) {
      for (const c of data.chats) {
        if (!c || !c.id || !Array.isArray(c.messages)) continue;
        await saveChat(c);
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
    "6. Does the behavior match the request without inventing APIs?",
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

  function fetchError(e, p, timedOut, userStopped) {
    if (userStopped) return new Error("Stopped.");
    if (timedOut) return new Error("The provider took too long to answer (3 minute limit).");
    if (e && e.name === "AbortError") return new Error("Stopped.");
    if (e instanceof TypeError) {
      return new Error(
        "Could not reach " + p.name + ". In a browser the provider must allow requests from " + host() +
          " (CORS). Check the base URL. " + String(e.message || ""),
      );
    }
    return new Error(String((e && e.message) || e));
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
    return new Error(msg);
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
        try {
          onData(JSON.parse(data));
        } catch {
          // keepalive / comment / non-JSON chunk
        }
      }
    }
  }

  const reasoningModel = (model) => /(^|[^a-z])(o1|o3|o4|gpt-5|reasoner|reasoning|thinking)([^a-z]|$)/i.test(String(model || ""));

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
        mergeContent(out, "user", parts);
      } else if (m.role === "assistant") {
        const parts = [];
        if (m.content) parts.push({ text: String(m.content) });
        for (const tc of m.toolCalls || []) parts.push({ functionCall: { name: tc.name, args: isObj(tc.args) ? tc.args : {} } });
        mergeContent(out, "model", parts);
      } else if (m.role === "tool") {
        const parts = [];
        let j = i;
        while (j < list.length && list[j].role === "tool") {
          const t = list[j];
          parts.push({ functionResponse: { name: t.name || "tool", response: { result: truncate(String(t.content || ""), MAX_TOOL_RESULT) } } });
          j++;
        }
        mergeContent(out, "user", parts);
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
    const model = String(p.model || "");
    const body = {
      model,
      messages: toOpenAIMessages(o.system, o.messages),
      stream: streaming,
    };
    if (reasoningModel(model)) {
      body.temperature = 1;
      body.max_completion_tokens = clamp(num(o.maxTokens, S.cfg.maxTokens), 256, 32000);
    } else {
      body.temperature = clamp(num(o.temperature, S.cfg.temperature), 0, 2);
      body.max_tokens = clamp(num(o.maxTokens, S.cfg.maxTokens), 256, 32000);
    }
    if (o.tools && o.tools.length) {
      body.tools = toolDefsOpenAI(o.tools);
      body.tool_choice = "auto";
    }
    if (S.cfg.nativeReasoning && p.type === "openai" && /openrouter|unorouter|chutes/i.test(p.id)) {
      body.reasoning = { effort: S.cfg.reasoningEffort || "medium" };
    }
    // No response_format: several free OpenAI-compatible endpoints reject it.
    // The planner/reviewer prompts already ask for JSON-only output.

    try {
      const res = await fetch(baseUrl(p) + "/chat/completions", { method: "POST", headers: authHeaders(p), body: JSON.stringify(body), signal: ab.signal });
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
      model: String(p.model || ""),
      max_tokens: maxTokens,
      system: o.system || "",
      messages: toAnthropicMessages(o.messages),
      stream: streaming,
    };
    if (o.tools && o.tools.length) body.tools = toolDefsAnthropic(o.tools);
    if (S.cfg.nativeReasoning) {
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
    const model = String(p.model || "").replace(/^models\//, "");
    const body = {
      contents: toGoogleMessages(o.messages),
      generationConfig: {
        temperature: clamp(num(o.temperature, S.cfg.temperature), 0, 2),
        maxOutputTokens: clamp(num(o.maxTokens, S.cfg.maxTokens), 256, 32000),
      },
    };
    if (o.system) body.systemInstruction = { parts: [{ text: String(o.system) }] };
    if (o.tools && o.tools.length) body.tools = [{ functionDeclarations: toolDefsGoogle(o.tools) }];
    if (S.cfg.nativeReasoning && /gemini-2\.5/.test(model)) {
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
        finish = "";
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
            calls.set(i, {
              id: part.functionCall.id || uid("call"),
              name: part.functionCall.name || "unknown_tool",
              args: isObj(part.functionCall.args) ? part.functionCall.args : {},
            });
          }
        }
      };
      await readSse(res, (j) => {
        if (!j || j.raw) return;
        if (j.error) throw new Error(String(j.error.message || j.error));
        if (j.promptFeedback && j.promptFeedback.blockReason) throw new Error("Google blocked the prompt: " + j.promptFeedback.blockReason);
        const c = j.candidates && j.candidates[0];
        if (!c) return;
        readParts(c.content && c.content.parts);
        if (c.finishReason) finish = c.finishReason;
      });
      return { text, reasoning, toolCalls: finishCalls(calls), finish, usage: null };
    } catch (e) {
      throw fetchError(e, p, ab.timedOut(), !!(o.signal && o.signal.aborted));
    } finally {
      ab.done();
    }
  }

  function streamChat(o) {
    const p = o.provider;
    if (!p) return Promise.reject(new Error("No provider selected."));
    if (!p.base) return Promise.reject(new Error("Set a base URL for " + p.name + " in Settings."));
    if (!p.model) return Promise.reject(new Error("Pick a model in Settings."));
    if (p.type === "anthropic") return streamAnthropic(o);
    if (p.type === "google") return streamGoogle(o);
    return streamOpenAI(o);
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
      if (Array.isArray(j.data)) ids = j.data.map((x) => (typeof x === "string" ? x : x && x.id)).filter(Boolean);
      else if (Array.isArray(j.models)) ids = j.models
        .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes("generateContent"))
        .map((m) => String(m.name || "").replace(/^models\//, ""))
        .filter(Boolean);
      ids = [...new Set(ids.map(String))].sort((a, b) => a.localeCompare(b));
      p.models = ids;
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
          if (j && j.id === id && !result) result = j;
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
    do {
      const r = await mcpRpc(server, "tools/list", cursor ? { cursor } : {});
      if (r && Array.isArray(r.tools)) all.push(...r.tools);
      cursor = r && r.nextCursor;
      pages++;
    } while (cursor && pages < 10);
    st.tools = all.filter((t) => t && t.name);
    server.toolsCache = st.tools.map((t) => ({ name: t.name, description: String(t.description || "").slice(0, 200) }));
    saveConfigSoon();
    return st.tools;
  }

  async function mcpCall(server, name, args) {
    const r = await mcpRpc(server, "tools/call", { name, arguments: isObj(args) ? args : {} });
    const parts = [];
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

  function extractCode(text) {
    const s = String(text == null ? "" : text);
    const blocks = [...s.matchAll(/```(?:js|javascript)?\s*\n([\s\S]*?)```/gi)].map((m) => m[1].trim()).filter(Boolean);
    if (blocks.length) return blocks.sort((a, b) => b.length - a.length)[0];
    const trimmed = s.trim().replace(/^```(?:js|javascript)?\s*\n/i, "").replace(/```\s*$/, "").trim();
    if (/^(?:\(\s*\)|function\s*\([^)]*\))\s*=>|^function\s*\(|^\(\(\s*\)/.test(trimmed) && trimmed.includes("{")) return trimmed;
    return "";
  }

  function splitAssistant(text) {
    const s = String(text == null ? "" : text);
    const open = /```(?:js|javascript)?\s*\n/i.exec(s);
    if (!open) return { prose: s.trim(), code: "", partial: false };
    const close = s.indexOf("```", open.index + open[0].length);
    if (close >= 0) {
      const code = s.slice(open.index + open[0].length, close).trim();
      const prose = s.slice(0, open.index) + "\n" + s.slice(close + 3);
      return { prose: prose.trim().replace(/\n{3,}/g, "\n\n"), code, partial: false };
    }
    const rest = s.slice(open.index + open[0].length);
    return { prose: s.slice(0, open.index).trim(), code: rest.trim(), partial: true };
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
  ];

  async function executeTool(name, args, signal) {
    const meta = (S.toolMap && S.toolMap[name]) || null;
    if (!meta) throw new Error("Unknown tool: " + name);
    const safeArgs = isObj(args) ? args : {};
    if (meta.kind === "local") {
      const tool = LOCAL_TOOLS.find((t) => t.name === meta.localName);
      if (!tool) throw new Error("Local tool missing: " + meta.localName);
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

  function syntaxCheck(code) {
    if (!window.FL_WORKSHOP || !window.FL_WORKSHOP.api || typeof window.FL_WORKSHOP.api.checkCode !== "function") return "";
    try {
      const err = window.FL_WORKSHOP.api.checkCode(code);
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
    const p = activeProvider();
    if (!p) throw new Error("No provider selected.");
    if (!p.model) throw new Error("Pick a model in Settings.");
    if (p.type !== "google" && /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(p.base) === false && !p.key) {
      throw new Error("Add an API key in Settings. This add-on does not ship one.");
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
        } else if (review.verdict === "fix" && review.issues.length) {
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

  /* ==========================================================================
   * UI — settings, model picker, chat list, MCP editor, dialogs and events.
   * ========================================================================*/

  function themeVarsInline() {
    const t = THEMES[THEMES[S.cfg.theme] ? S.cfg.theme : "dark"];
    return ["bg", "panel", "line", "tx", "mu", "acc", "ok", "warn", "err", "code", "soft"]
      .map((k) => "--a-" + k + ":" + t[k])
      .join(";");
  }

  function showModal({ title, body, buttons }) {
    return new Promise((resolve) => {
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
    if ((server.allowedTools || []).includes(name)) return true;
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
      server.allowedTools = [...new Set((server.allowedTools || []).concat([name]))];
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
    const opts = Object.entries(S.cfg.providers).map(([id, x]) => '<option value="' + esc(id) + '"' + (id === S.cfg.providerId ? " selected" : "") + ">" + esc(x.name || id) + "</option>").join("");
    const datalist = (p.models || []).map((m) => "<option value=\"" + esc(m) + "\"></option>").join("");
    return [
      '<div class="aipp-card">',
      '<label class="aipp-field"><span>Provider</span><select class="aipp-select" data-aipp-change="provider">' + opts + "</select></label>",
      '<p class="aipp-hint">' + esc(p.note || "Bring your own key; it stays in this browser.") + "</p>",
      '<label class="aipp-field"><span>Base URL</span><input class="aipp-input" data-aipp-field="base" value="' + esc(p.base) + '" spellcheck="false" autocomplete="off"></label>',
      '<label class="aipp-field"><span>API key <span style="opacity:.7">(never sent anywhere except this provider)</span></span>',
      '<span style="display:flex;gap:6px"><input class="aipp-input" data-aipp-field="key" type="' + (S.ui.showKey ? "text" : "password") + '" value="' + esc(p.key) + '" autocomplete="off" spellcheck="false">' +
      '<button type="button" class="aipp-btn" data-aipp-act="toggle-key">' + (S.ui.showKey ? "Hide" : "Show") + "</button></span></label>",
      '<label class="aipp-field"><span>Model</span><input class="aipp-input" data-aipp-field="model" list="aippModels" value="' + esc(p.model) + '" spellcheck="false" autocomplete="off"></label>',
      '<datalist id="aippModels">' + datalist + "</datalist>",
      '<div class="aipp-act"><button type="button" class="aipp-btn" data-aipp-act="fetch-models">Fetch models</button><button type="button" class="aipp-btn" data-aipp-act="test-provider">Test connection</button></div>',
      "<details class=\"aipp-detail\"><summary>Advanced headers (JSON)</summary><div class=\"aipp-detail-body\">" +
      '<textarea class="aipp-area" data-aipp-field="headers" spellcheck="false">' + esc(JSON.stringify(p.headers || {}, null, 2)) + "</textarea>" +
      '<p class="aipp-hint">Extra headers for this provider or MCP-style gateway. Saved locally.</p></div></details>',
      '<p class="aipp-hint">Type: ' + esc(p.type) + ". Keys are stored in IndexedDB, not encrypted. Use a key you can revoke." + "</p>",
      "</div>",
    ].join("");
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
      '<label class="aipp-field"><span>Max tokens</span><input class="aipp-input" type="number" min="256" max="32000" value="' + num(S.cfg.maxTokens, 4096) + '" data-aipp-field="maxTokens"></label>',
      '<label class="aipp-field"><span>History turns sent to the model</span><input class="aipp-input" type="number" min="0" max="30" value="' + num(S.cfg.historyTurns, 10) + '" data-aipp-field="historyTurns"></label>',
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
      '<label class="aipp-check"><input type="checkbox" data-aipp-toggle="localTools"' + (S.cfg.localTools ? " checked" : "") + "><span>Enable built-in tools (game API lookup, code check, installed mods)</span></label>",
      '<label class="aipp-check"><input type="checkbox" data-aipp-toggle="autoApproveTools"' + (S.cfg.autoApproveTools ? " checked" : "") + "><span>Auto-approve MCP tool calls</span></label>",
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
      '<p class="aipp-hint">Exports never include API keys or MCP tokens unless you choose the explicit option.</p></div>',
      '<div class="aipp-card"><b>Import</b><div class="aipp-act"><button type="button" class="aipp-btn" data-aipp-act="import">Pick an export .json</button>' +
      '<button type="button" class="aipp-btn" data-aipp-act="legacy-import">Import old Make a mod chat</button></div></div>',
      '<div class="aipp-card"><b>Clean up</b><div class="aipp-act">' +
      '<button type="button" class="aipp-btn" data-aipp-act="clear-chats">Delete all chats</button>' +
      '<button type="button" class="aipp-btn danger" data-aipp-act="clear-keys">Erase keys</button>' +
      '<button type="button" class="aipp-btn danger" data-aipp-act="wipe">Erase everything</button></div>' +
      '<p class="aipp-hint">Storage: <span id="aippStorage">checking…</span></p></div>',
      '<div class="aipp-card"><b>Theme</b><select class="aipp-select" data-aipp-change="theme">' +
      Object.entries(THEMES).map(([k, v]) => '<option value="' + k + '"' + (S.cfg.theme === k ? " selected" : "") + ">" + esc(k[0].toUpperCase() + k.slice(1)) + "</option>").join("") +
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
    const models = (p.models || []).filter((m) => !filter || String(m).toLowerCase().includes(filter));
    const list = gameList();
    if (!list) return;
    list.innerHTML = [
      '<div class="aipp-card">',
      '<label class="aipp-field"><span>Filter</span><input class="aipp-input" data-aipp-change="modelFilter" value="' + esc(S.ui.modelFilter || "") + '" placeholder="model name"></label>',
      '<label class="aipp-field"><span>Custom model id</span><input class="aipp-input" data-aipp-field="customModel" value="' + esc(activeModel()) + '" spellcheck="false"></label>',
      '<div class="aipp-act"><button type="button" class="aipp-btn primary" data-aipp-act="apply-model">Use this model</button>' +
      '<button type="button" class="aipp-btn" data-aipp-act="fetch-models">Fetch from provider</button></div>',
      "</div>",
      '<div class="aipp-card"><b>' + esc(p.name) + "</b><p>" + (p.models || []).length + " cached model(s)." + "</p></div>",
      (models.length
        ? models.map((m) => '<div class="aipp-listrow" data-aipp-act="model-pick" data-model="' + esc(m) + '"><div class="t"><b>' + esc(m) + "</b></div></div>").join("")
        : '<div class="aipp-card"><p>No cached models. Type one above or fetch the list.</p></div>'),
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
    const chats = S.chats.filter((c) => !filter || String(c.title || "").toLowerCase().includes(filter));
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
        ? '<div class="aipp-card"><b>Tools</b><p>Leave every box unchecked to allow all tools.</p>' +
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
        renderChat();
      }),
      "open-chat": safe(async () => {
        const c = await getChat(id);
        if (!c) return toast("Chat", "That chat is gone.");
        S.chat = c;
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
      install: safe(() => {
        if (!code) return toast("Code", "No code to install.");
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
      regenerate: safe(() => regenerateLast()),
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
        renderSettings();
      } else if (what === "preset") {
        const p = presetById(t.value);
        S.cfg.systemPromptPreset = p.id;
        S.cfg.systemPrompt = p.text || "";
        saveConfigSoon();
        renderSettings();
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
        const set = new Set(s.allowedTools || []);
        t.checked ? set.add(name) : set.delete(name);
        s.allowedTools = [...set];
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
    if (t.dataset.aippField === "maxTokens" || t.dataset.aippField === "historyTurns") {
      const key = t.dataset.aippField;
      S.cfg[key] = clamp(num(t.value, key === "maxTokens" ? 4096 : 10), key === "maxTokens" ? 256 : 0, key === "maxTokens" ? 32000 : 30);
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
      } else if (field === "headers" || field === "maxTokens" || field === "historyTurns") {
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
    extractCode,
    splitAssistant,
    validateMod,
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
    PROVIDER_PRESETS,
    PROMPT_PRESETS,
    open: openPlus,
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
