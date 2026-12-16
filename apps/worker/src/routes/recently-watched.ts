import { RecentlyWatched } from "@vishgupta/shared";
import { ZodError } from "zod";
import { LetterboxdError } from "../letterboxd/feed.ts";
import { RECENTLY_WATCHED_KEY, syncLetterboxd } from "../letterboxd/sync.ts";
import type { RouteHandler } from "./handler.ts";
import { error, hasQuery, json } from "./respond.ts";

// kv changes hourly, so a few minutes at the edge costs little freshness
const TTL_SECONDS = 5 * 60;

export const recentlyWatched: RouteHandler = async (request, env) => {
  if (hasQuery(request)) {
    return error(400, "query parameters are not supported");
  }

  try {
    // the cron fills kv in production; previews, local dev and fresh deploys sync on demand
    const data = (await readSynced(env)) ?? (await syncLetterboxd(env));
    return json(data, 200, TTL_SECONDS);
  } catch (err) {
    if (err instanceof LetterboxdError) {
      console.error(`letterboxd: ${err.message}`, err.cause);
      return error(503, "letterboxd is unavailable");
    }
    if (err instanceof ZodError) {
      console.error("unexpected letterboxd feed", err.issues);
      return error(502, "unexpected response from letterboxd");
    }
    console.error("recently watched failed", err);
    return error(500, "internal error");
  }
};

// anything missing or not matching the current contract counts as not synced
async function readSynced(env: Env): Promise<RecentlyWatched | null> {
  const result = RecentlyWatched.safeParse(
    await env.CACHE.get(RECENTLY_WATCHED_KEY, "json"),
  );
  return result.success ? result.data : null;
}
