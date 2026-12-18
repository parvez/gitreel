/**
 * Try the landing page locally without a GitHub token.
 *
 *   npm run dev            # http://localhost:3000
 *   PORT=4000 npm run dev
 *
 * Serves public/ from this folder and forwards card and data requests
 * (/story, /stats, /api) to the live site, or to GITREEL_UPSTREAM if set.
 */
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";

const PORT = Number(process.env.PORT ?? 3000);
const UPSTREAM = (process.env.GITREEL_UPSTREAM ?? "https://gitreel.banners.sh").replace(/\/$/, "");
const PUBLIC = join(process.cwd(), "public");
const FORWARD = /^\/(?:story|stats|api)\//;
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };
const PASS = ["content-type", "cache-control", "content-security-policy", "x-content-type-options"];

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  try {
    if (FORWARD.test(url.pathname)) {
      const up = await fetch(UPSTREAM + url.pathname + url.search, { signal: AbortSignal.timeout(40_000) });
      const headers: Record<string, string> = {};
      for (const h of PASS) {
        const v = up.headers.get(h);
        if (v) headers[h] = v;
      }
      res.writeHead(up.status, headers).end(Buffer.from(await up.arrayBuffer()));
      console.log(`${up.status} ${url.pathname}${url.search} (from ${UPSTREAM})`);
      return;
    }
    const file = normalize(join(PUBLIC, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname)));
    if (!file.startsWith(PUBLIC + sep)) {
      res.writeHead(403).end("Forbidden");
      return;
    }
    const body = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" }).end(body);
  } catch (e) {
    const missing = (e as NodeJS.ErrnoException).code === "ENOENT";
    res.writeHead(missing ? 404 : 502, { "content-type": "text/plain" }).end(missing ? "Not found" : `Couldn't reach ${UPSTREAM}`);
    if (!missing) console.error(`502 ${url.pathname}: ${(e as Error).message}`);
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`gitreel page at http://localhost:${PORT}  (cards from ${UPSTREAM})`);
});
