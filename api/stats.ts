import { defaultDeps } from "../src/deps.js";
import { handleStats } from "../src/handler.js";

/** GET /api/stats?user=NAME — the facts behind the cards, as JSON. */
export default {
  fetch(request: Request): Promise<Response> {
    return handleStats(request, defaultDeps());
  },
};
