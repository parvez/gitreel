/**
 * Write sample cards to a folder, for looking at them in a browser.
 *
 *   npx tsx scripts/render-samples.ts <raw.json | stats.json> <out-dir> [tz]
 *
 * Accepts either RawData (as cached) or Stats (as /api/stats returns).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { compute } from "../src/compute.js";
import { renderChapter, renderStory } from "../src/svg/render.js";
import type { RawData, Stats } from "../src/types.js";

const [input, out, tz] = process.argv.slice(2);
if (!input || !out) {
  console.error("usage: render-samples.ts <raw.json|stats.json> <out-dir> [tz]");
  process.exit(2);
}
const data = JSON.parse(readFileSync(input, "utf8"));
const stats: Stats = "repos" in data ? compute(data as RawData, { now: new Date(), tz: tz ?? null }) : (data as Stats);
mkdirSync(out, { recursive: true });
for (const id of stats.available) {
  const svg = renderChapter(id, stats);
  writeFileSync(join(out, `${id}.svg`), svg);
  console.log(`${id.padEnd(12)} ${(svg.length / 1024).toFixed(1)} KB`);
}
const story = renderStory(stats, { chapters: stats.available, poster: "summary" });
writeFileSync(join(out, "story.svg"), story);
console.log(`${"story".padEnd(12)} ${(story.length / 1024).toFixed(1)} KB`);
