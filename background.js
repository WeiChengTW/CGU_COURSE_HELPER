/* global importScripts, initSqlJs, CGUSqliteRules, CGUDbCache, chrome */
"use strict";

importScripts("vendor/sql-asm.js", "lib/sqlite_rules.js", "db_cache.js");

const dbCache = CGUDbCache.createDbCache({
  openRules: (bytes, source) => CGUSqliteRules.open(bytes, initSqlJs, source),
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== "object") return false;

  if (message.type === "GET_RULES") {
    dbCache
      .getRules({ forceRefresh: Boolean(message.forceRefresh) })
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: error?.message || String(error) }));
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
