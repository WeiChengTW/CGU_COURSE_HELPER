const test = require("node:test");
const assert = require("node:assert/strict");
const { createDbCache } = require("../db_cache.js");

function createMemoryCaches() {
  const buckets = new Map();
  return {
    async open(name) {
      if (!buckets.has(name)) buckets.set(name, new Map());
      const store = buckets.get(name);
      return {
        async match(key) {
          const res = store.get(key);
          return res ? res.clone() : undefined;
        },
        async put(key, response) {
          store.set(key, response.clone());
        },
      };
    },
    async delete(name) {
      return buckets.delete(name);
    },
  };
}

const sampleRules = (tag) => ({
  version: 1,
  tag,
  departments: [{ id: 1, name: "資訊工程學系" }],
  programs: [],
  general: [],
  courses: [],
});

test("fetches DB once, caches parsed rules within TTL, and revalidates with ETag 304", async () => {
  let clock = 1000;
  let fetchCalls = 0;
  let openCalls = 0;
  const seenHeaders = [];
  const cachesApi = createMemoryCaches();

  const cache = createDbCache({
    cachesApi,
    ttlMs: 10_000,
    now: () => clock,
    fetchFn: async (_url, init) => {
      fetchCalls += 1;
      seenHeaders.push(init?.headers || {});
      if (fetchCalls === 1) {
        return new Response(new Uint8Array([1, 2, 3, 4]), {
          status: 200,
          headers: { etag: '"v1"' },
        });
      }
      return new Response(null, { status: 304, headers: { etag: '"v1"' } });
    },
    openRules: async (bytes, source) => {
      openCalls += 1;
      assert.equal(bytes.byteLength, 4);
      assert.equal(source.kind, "github_raw_sqlite");
      return sampleRules("v1");
    },
  });

  // 1. Cold start -> fetches and parses
  const first = await cache.getRules();
  assert.equal(first.fromCache, false);
  assert.equal(first.stale, false);
  assert.equal(first.rules.tag, "v1");
  assert.equal(fetchCalls, 1);
  assert.equal(openCalls, 1);

  // 2. Within TTL -> serves directly from cache without network
  clock += 5_000;
  const second = await cache.getRules();
  assert.equal(second.fromCache, true);
  assert.equal(second.revalidated, false);
  assert.equal(fetchCalls, 1);
  assert.equal(openCalls, 1);

  // 3. After TTL expires -> sends If-None-Match and reuses cache on 304
  clock += 10_000;
  const third = await cache.getRules();
  assert.equal(third.fromCache, true);
  assert.equal(third.revalidated, true);
  assert.equal(fetchCalls, 2);
  assert.equal(openCalls, 1);
  assert.equal(seenHeaders[1]["If-None-Match"], '"v1"');

  const status = await cache.getStatus();
  assert.equal(status.cached, true);
  assert.equal(status.etag, '"v1"');
  assert.equal(status.expired, false);
});

test("falls back to stale cache when network fails and throws when no cache exists", async () => {
  let clock = 1000;
  let online = true;
  const cachesApi = createMemoryCaches();

  const cache = createDbCache({
    cachesApi,
    ttlMs: 1_000,
    now: () => clock,
    fetchFn: async () => {
      if (!online) throw new Error("network down");
      return new Response(new Uint8Array([9, 8]), { status: 200, headers: { etag: '"v1"' } });
    },
    openRules: async () => sampleRules("cached-v1"),
  });

  await cache.getRules();
  online = false;
  clock += 5_000;

  const fallback = await cache.getRules();
  assert.equal(fallback.fromCache, true);
  assert.equal(fallback.stale, true);
  assert.equal(fallback.rules.tag, "cached-v1");
  assert.match(fallback.error, /network down/);

  await cache.clearCache();
  assert.equal((await cache.getStatus()).cached, false);
  await assert.rejects(() => cache.getRules(), /network down/);
});

test("deduplicates concurrent fetches and updates cache on forceRefresh 200", async () => {
  let fetchCalls = 0;
  let version = 1;
  const cachesApi = createMemoryCaches();

  const cache = createDbCache({
    cachesApi,
    ttlMs: 60_000,
    fetchFn: async () => {
      fetchCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return new Response(new Uint8Array([version]), {
        status: 200,
        headers: { etag: `"v${version}"` },
      });
    },
    openRules: async () => sampleRules(`v${version}`),
  });

  const [a, b] = await Promise.all([cache.getRules(), cache.getRules()]);
  assert.equal(fetchCalls, 1);
  assert.equal(a.rules.tag, "v1");
  assert.equal(b.rules.tag, "v1");

  version = 2;
  const refreshed = await cache.getRules({ forceRefresh: true });
  assert.equal(fetchCalls, 2);
  assert.equal(refreshed.fromCache, false);
  assert.equal(refreshed.rules.tag, "v2");
  assert.equal(refreshed.meta.etag, '"v2"');
});
