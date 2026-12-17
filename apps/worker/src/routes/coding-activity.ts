import type { CodingActivity } from "@vishgupta/shared";
import { ZodError } from "zod";
import { getLastActiveAt } from "../wakatime/client.ts";
import { WakaTimeError } from "../wakatime/errors.ts";
import { CodingStats } from "../wakatime/map.ts";
import { CODING_STATS_KEY, syncWakaTime } from "../wakatime/sync.ts";
import type { RouteHandler } from "./handler.ts";
import { error, hasQuery, json } from "./respond.ts";

// short enough for "coding now" to feel live, long enough to spare wakatime
const TTL_SECONDS = 60;

export const codingActivity: RouteHandler = async (request, env) => {
  if (hasQuery(request)) {
    return error(400, "query parameters are not supported");
  }

  try {
    const [stats, lastActiveAt] = await Promise.all([
      readOrSync(env),
      lastActive(env),
    ]);
    return json(
      { ...stats, lastActiveAt } satisfies CodingActivity,
      200,
      TTL_SECONDS,
    );
  } catch (err) {
    if (err instanceof WakaTimeError) {
      console.error(`wakatime ${err.kind}: ${err.message}`, err.cause);
      return error(503, "wakatime is unavailable");
    }
    if (err instanceof ZodError) {
      console.error("unexpected wakatime response", err.issues);
      return error(502, "unexpected response from wakatime");
    }
    console.error("coding activity failed", err);
    return error(500, "internal error");
  }
};

// the cron fills kv in production; previews, local dev and fresh deploys sync on demand
async function readOrSync(env: Env): Promise<CodingStats> {
  const result = CodingStats.safeParse(
    await env.CACHE.get(CODING_STATS_KEY, "json"),
  );
  return result.success ? result.data : syncWakaTime(env);
}

// optional: a failed check hides the indicator instead of failing the whole response
async function lastActive(env: Env): Promise<string | null> {
  try {
    return await getLastActiveAt(env);
  } catch (err) {
    console.error("wakatime last active check failed", err);
    return null;
  }
}
