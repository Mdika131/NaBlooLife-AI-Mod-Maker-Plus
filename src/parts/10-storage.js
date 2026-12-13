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
