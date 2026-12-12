/** Response helpers with gitreel's cache and safety headers. */

export type CacheKind = "long" | "hour" | "short";

const BROWSER: Record<CacheKind, string> = {
  long: "public, max-age=3600",
  hour: "public, max-age=3600",
  short: "public, max-age=600",
};
const CDN: Record<CacheKind, string> = {
  long: "max-age=86400, stale-while-revalidate=604800",
  hour: "max-age=3600",
  short: "max-age=600",
};

export function svgResponse(svg: string, cache: CacheKind): Response {
  return new Response(svg, {
    status: 200,
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": BROWSER[cache],
      "vercel-cdn-cache-control": CDN[cache],
      "x-content-type-options": "nosniff",
      // If someone opens the image directly, nothing in it can run or load.
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:",
    },
  });
}

export function jsonResponse(body: unknown, status: number, cache: CacheKind | "none"): Response {
  const headers: Record<string, string> = {
    "content-type": "application/json; charset=utf-8",
    "x-content-type-options": "nosniff",
    "access-control-allow-origin": "*",
  };
  if (cache === "none") headers["cache-control"] = "no-store";
  else {
    headers["cache-control"] = BROWSER[cache];
    headers["vercel-cdn-cache-control"] = CDN[cache];
  }
  return new Response(JSON.stringify(body), { status, headers });
}
