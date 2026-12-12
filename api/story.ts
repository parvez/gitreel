import { defaultDeps } from "../src/deps.js";
import { handleStory } from "../src/handler.js";

/** GET /api/story?user=NAME — the animated story card, or one chapter with &chapter=. */
export default {
  fetch(request: Request): Promise<Response> {
    return handleStory(request, defaultDeps());
  },
};
