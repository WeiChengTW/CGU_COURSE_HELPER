/* global importScripts, initSqlJs, CGUSqliteRules, CGUDbCache, chrome */
"use strict";

importScripts("vendor/sql-asm.js", "lib/sqlite_rules.js", "db_cache.js");

const dbCache = CGUDbCache.createDbCache({
  openRules: (bytes, source) => CGUSqliteRules.open(bytes, initSqlJs, source),
  loadBundledRules: async () => {
    const res = await fetch(chrome.runtime.getURL("data/rules.json"));
    if (!res.ok) throw new Error(`Bundled rules HTTP ${res.status}`);
    return res.json();
  },
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== "object") return false;

  if (message.type === "GET_RULES") {
    // Keep MV3 service worker alive while downloading/parsing the 36MB SQLite DB
    const keepAlive = setInterval(() => {
      chrome.runtime.getPlatformInfo(() => {});
    }, 15000);
    dbCache
      .getRules({ forceRefresh: Boolean(message.forceRefresh) })
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: error?.message || String(error) }))
      .finally(() => clearInterval(keepAlive));
    return true;
  }

  if (message.type === "GET_CACHE_STATUS") {
    dbCache
      .getStatus()
      .then((status) => sendResponse({ ok: true, status }))
      .catch((error) => sendResponse({ ok: false, error: error?.message || String(error) }));
    return true;
  }

  if (message.type === "CLEAR_CACHE") {
    dbCache
      .clearCache()
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: error?.message || String(error) }));
    return true;
  }

  return false;
});
