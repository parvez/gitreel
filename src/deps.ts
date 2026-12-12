import { getCache } from "@vercel/functions";
import type { KV } from "./cache.js";
import type { Deps } from "./handler.js";

/** Production wiring: environment variables, global fetch and the Vercel Runtime Cache. */
export function defaultDeps(): Deps {
  const cache = getCache({ namespace: "gitreel" });
  const kv: KV = {
    get: (key) => cache.get(key),
    set: (key, value, { ttl }) => cache.set(key, value, { ttl, name: key.split(":")[0] }),
  };
  const allowed = (process.env.ALLOWED_USERS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return {
    token: process.env.GITHUB_TOKEN || undefined,
    fetch: globalThis.fetch.bind(globalThis),
    kv,
    now: () => new Date(),
    allowedUsers: allowed.length ? allowed : null,
  };
}
