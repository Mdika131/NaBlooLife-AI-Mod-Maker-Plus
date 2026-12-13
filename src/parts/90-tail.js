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
