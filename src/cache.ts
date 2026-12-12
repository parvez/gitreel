import { GitHubError, type FetchResult } from "./github.js";

/** The small part of a key-value cache gitreel needs (Vercel Runtime Cache in production). */
export interface KV {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown, opts: { ttl: number }): Promise<void>;
}

const HOUR = 3600;
const DAY = 24 * HOUR;

/** In-memory KV for tests and local runs. */
export function memoryKV(now: () => Date = () => new Date()): KV {
  const m = new Map<string, { value: unknown; until: number }>();
  return {
    async get(key) {
      const e = m.get(key);
      if (!e || e.until <= now().getTime()) return null;
      return structuredClone(e.value);
    },
    async set(key, value, { ttl }) {
      m.set(key, { value: structuredClone(value), until: now().getTime() + ttl * 1000 });
    },
  };
}

interface Entry {
  result: FetchResult;
  fetchedAt: string;
}

function isEntry(x: unknown): x is Entry {
  return !!x && typeof x === "object" && "result" in x && "fetchedAt" in x;
}

async function safeGet(kv: KV, key: string): Promise<unknown> {
  try {
    return await kv.get(key);
  } catch {
    return null;
  }
}

async function safeSet(kv: KV, key: string, value: unknown, ttl: number): Promise<void> {
  try {
    await kv.set(key, value, { ttl });
  } catch {
    // A cache failure only costs a refetch next time.
  }
}

const inflight = new Map<string, Promise<FetchResult>>();

/**
 * One person's GitHub data: fresh from the cache when under a day old
 * (an hour for "no such user" and organisations), otherwise fetched again.
 * If GitHub fails and an older copy exists, that copy is used (stale: true).
 */
export async function loadUser(
  login: string,
  deps: { kv: KV; now: Date; load: () => Promise<FetchResult> },
): Promise<{ result: FetchResult; stale: boolean }> {
  const key = `user:v1:${login.toLowerCase()}`;
  const cached = await safeGet(deps.kv, key);
  const entry = isEntry(cached) ? cached : null;
  if (entry) {
    const age = (deps.now.getTime() - new Date(entry.fetchedAt).getTime()) / 1000;
    const freshFor = entry.result.kind === "ok" ? DAY : HOUR;
    if (age < freshFor) return { result: entry.result, stale: false };
  }
  try {
    let p = inflight.get(key);
    if (!p) {
      p = deps.load().finally(() => inflight.delete(key));
      inflight.set(key, p);
    }
    const result = await p;
    await safeSet(deps.kv, key, { result, fetchedAt: deps.now.toISOString() } satisfies Entry, result.kind === "ok" ? 7 * DAY : HOUR);
    return { result, stale: false };
  } catch (e) {
    if (entry && entry.result.kind === "ok") return { result: entry.result, stale: true };
    throw e;
  }
}

/** The newest account id, cached for a day; null if unknown. */
export async function cachedNewestId(kv: KV, load: () => Promise<number | null>): Promise<number | null> {
  const key = "newest-id:v1";
  const hit = await safeGet(kv, key);
  if (typeof hit === "number") return hit;
  const id = await load();
  if (id !== null) await safeSet(kv, key, id, DAY);
  return id;
}

export { GitHubError };
