  /* ==========================================================================
   * Boot — wait for the game UI, hook the existing Workshop row, nothing more.
   * ========================================================================*/

  async function openPlus(source) {
    S.openedVia = source === "workshop" ? "workshop" : "menu";
    S.enabled = true;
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

  function startHooks() {
    S.enabled = true;
    aippCss();
    wireDelegates();
    installRowHook();
    installMenuHook();
    installNavObserver();
  }

  function stopHooks() {
    S.enabled = false;
    if (S.run) stopRun();
    removeHooks();
    teardown();
  }

  function boot() {
    const list = gameList();
    if (!list || !gameTitle() || !gameScreen()) return setTimeout(boot, 80);
    try {
      aippCss();
      wireDelegates();
      // Proper Custom Mod Source lifecycle when available: on()/off() can be
      // toggled from Settings without a reload. Fall back to direct install
      // in the harness / older loaders.
      let registered = false;
      try {
        if (window.MOD_SOURCES && typeof MOD_SOURCES.register === "function") {
          registered = MOD_SOURCES.register({
            on() {
              startHooks();
            },
            off() {
              stopHooks();
            },
          });
        }
      } catch (e) {
        console.warn("[aipp] register failed", e);
      }
      if (!registered) startHooks();
      console.log("[aipp] AI Mod Maker+ " + VERSION + " ready (standalone menu row; legacy Workshop hook kept)");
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
    resolveModel,
    modelCapability,
    isRetryableError,
    sanitizeImportedChat,
    sandboxSmokeTest,
    buildHistorySafe,
    validateToolArgs,
    installMenuHook,
    startHooks,
    PROVIDER_PRESETS,
    addProviderProfile,
    removeProviderProfile,
    renameProviderProfile,
    providerLabel,
    isChatModel,
    IMAGE_GEN_RE,
    PROMPT_PRESETS,
    open: openPlus,
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
