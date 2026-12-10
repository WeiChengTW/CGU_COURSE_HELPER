(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.CGUDbCache = api;
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";

  const REPOSITORY = "WeiChengTW/CodexCGU";
  const DATABASE_BRANCH = "William";
  const DATABASE_PATH = "cgu_courses.db";
  const SQLITE_URL = `https://raw.githubusercontent.com/${REPOSITORY}/${DATABASE_BRANCH}/${DATABASE_PATH}`;
  const CACHE_NAME = "cgu-course-helper-db-v2";
  const RULES_CACHE_KEY = "https://cgu-course-helper.local/cache/rules-v1.json";
  const META_CACHE_KEY = "https://cgu-course-helper.local/cache/meta-v1.json";
  const DEFAULT_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
  const FETCH_TIMEOUT_MS = 180000;

  function createDbCache(options = {}) {
    const fetchFn = options.fetchFn || globalThis.fetch.bind(globalThis);
    const cachesApi = options.cachesApi !== undefined ? options.cachesApi : globalThis.caches;
    const openRules = options.openRules;
    const loadBundledRules = typeof options.loadBundledRules === "function" ? options.loadBundledRules : null;
    const url = options.url || SQLITE_URL;
    const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
    const timeoutMs = options.timeoutMs ?? FETCH_TIMEOUT_MS;
    const now = options.now || (() => Date.now());
    const cacheName = options.cacheName || CACHE_NAME;

    if (typeof openRules !== "function") {
      throw new Error("createDbCache requires an openRules(bytes, source) function");
    }

    let memoryEntry = null;
    let inFlight = null;

    async function openCache() {
      if (!cachesApi || typeof cachesApi.open !== "function") return null;
      return cachesApi.open(cacheName);
    }

    async function readMetaFromCache() {
      if (memoryEntry?.meta) return memoryEntry.meta;
      const cache = await openCache();
      if (!cache) return null;
      const response = await cache.match(META_CACHE_KEY);
      if (!response) return null;
      try {
        return await response.json();
      } catch (_) {
        return null;
      }
    }

    async function readEntryFromCache() {
      if (memoryEntry) return memoryEntry;
      const cache = await openCache();
      if (!cache) return null;
      const [rulesRes, metaRes] = await Promise.all([
        cache.match(RULES_CACHE_KEY),
        cache.match(META_CACHE_KEY),
      ]);
      if (!rulesRes || !metaRes) return null;
      try {
        const [rules, meta] = await Promise.all([rulesRes.json(), metaRes.json()]);
        if (rules?.version !== 1 || !Array.isArray(rules.departments)) return null;
        memoryEntry = { rules, meta };
        return memoryEntry;
      } catch (_) {
        return null;
      }
    }

    async function writeMetaToCache(meta) {
      const cache = await openCache();
      if (!cache) return;
      await cache.put(
        META_CACHE_KEY,
        new Response(JSON.stringify(meta), {
          headers: { "Content-Type": "application/json; charset=utf-8" },
        }),
      );
    }

    async function writeEntryToCache(rules, meta) {
      memoryEntry = { rules, meta };
      const cache = await openCache();
      if (!cache) return;
      await Promise.all([
        cache.put(
          RULES_CACHE_KEY,
          new Response(JSON.stringify(rules), {
            headers: { "Content-Type": "application/json; charset=utf-8" },
          }),
        ),
        cache.put(
          META_CACHE_KEY,
          new Response(JSON.stringify(meta), {
            headers: { "Content-Type": "application/json; charset=utf-8" },
          }),
        ),
      ]);
    }

    async function fetchAndUpdate(cached) {
      const headers = {};
      if (cached?.meta?.etag) {
        headers["If-None-Match"] = cached.meta.etag;
      }
      const fetchInit = {
        credentials: "omit",
        cache: "no-cache",
        headers,
      };
      if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
        fetchInit.signal = AbortSignal.timeout(timeoutMs);
      }

      const response = await fetchFn(url, fetchInit);
      const timestamp = now();

      if (response.status === 304 && cached) {
        const updatedMeta = {
          ...cached.meta,
          checkedAt: timestamp,
          etag: response.headers?.get?.("etag") || cached.meta.etag || null,
        };
        memoryEntry = { rules: cached.rules, meta: updatedMeta };
        await writeMetaToCache(updatedMeta);
        return {
          rules: cached.rules,
          meta: updatedMeta,
          fromCache: true,
          stale: false,
          revalidated: true,
        };
      }

      if (!response.ok || response.status === 206) {
        throw new Error(`HTTP ${response.status}`);
      }

      const bytes = await response.arrayBuffer();
      const source = {
        kind: "github_raw_sqlite",
        path: DATABASE_PATH,
        url,
      };
      const rules = await openRules(bytes, source);
      const meta = {
        url,
        branch: DATABASE_BRANCH,
        path: DATABASE_PATH,
        etag: response.headers?.get?.("etag") || null,
        cachedAt: timestamp,
        checkedAt: timestamp,
        dbSize: bytes.byteLength,
      };
      await writeEntryToCache(rules, meta);
      return {
        rules,
        meta,
        fromCache: false,
        stale: false,
        revalidated: false,
      };
    }

    async function getRules({ forceRefresh = false } = {}) {
      const cached = await readEntryFromCache();
      const fresh = cached && (now() - (cached.meta?.checkedAt || 0)) < ttlMs;

      if (fresh && !forceRefresh) {
        return {
          rules: cached.rules,
          meta: cached.meta,
          fromCache: true,
          stale: false,
          revalidated: false,
        };
      }

      // Instant boot from bundled snapshot when not forcing remote refresh
      if (!cached && !forceRefresh && loadBundledRules) {
        try {
          const bundled = await loadBundledRules();
          if (bundled?.version === 1 && Array.isArray(bundled.departments)) {
            const timestamp = now();
            const meta = {
              url,
              branch: DATABASE_BRANCH,
              path: DATABASE_PATH,
              etag: null,
              cachedAt: timestamp,
              checkedAt: timestamp,
              bundled: true,
            };
            memoryEntry = { rules: bundled, meta };
            return {
              rules: bundled,
              meta,
              fromCache: true,
              bundled: true,
              stale: false,
              revalidated: false,
            };
          }
        } catch (_) {
          // Fall through to remote fetch.
        }
      }

      if (!inFlight) {
        inFlight = fetchAndUpdate(cached)
          .catch(async (error) => {
            if (cached) {
              return {
                rules: cached.rules,
                meta: cached.meta,
                fromCache: true,
                stale: true,
                revalidated: false,
                error: error.message || String(error),
              };
            }
            if (loadBundledRules) {
              const bundled = await loadBundledRules().catch(() => null);
              if (bundled?.version === 1 && Array.isArray(bundled.departments)) {
                return {
                  rules: bundled,
                  meta: { url, branch: DATABASE_BRANCH, path: DATABASE_PATH, bundled: true, cachedAt: now() },
                  fromCache: true,
                  bundled: true,
                  stale: true,
                  revalidated: false,
                  error: error.message || String(error),
                };
              }
            }
            throw error;
          })
          .finally(() => {
            inFlight = null;
          });
      }

      return inFlight;
    }

    async function getStatus() {
      const meta = await readMetaFromCache();
      if (!meta) {
        return {
          cached: false,
          url,
          ttlMs,
        };
      }
      return {
        cached: true,
        ...meta,
        ttlMs,
        expired: (now() - (meta.checkedAt || 0)) >= ttlMs,
      };
    }

    async function clearCache() {
      memoryEntry = null;
      if (cachesApi && typeof cachesApi.delete === "function") {
        await cachesApi.delete(cacheName);
      }
    }

    return { getRules, getStatus, clearCache };
  }

  return {
    REPOSITORY,
    DATABASE_BRANCH,
    DATABASE_PATH,
    SQLITE_URL,
    CACHE_NAME,
    DEFAULT_TTL_MS,
    createDbCache,
  };
});
