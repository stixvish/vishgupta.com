import type { GamingActivity } from "@vishgupta/shared";
import { ZodError } from "zod";
import { getPresence } from "../xbox/client.ts";
import { XboxError } from "../xbox/errors.ts";
import { toActivity, toPlaying, XboxSnapshot } from "../xbox/map.ts";
import type { Presence } from "../xbox/schemas.ts";
import { syncXbox, XBOX_SNAPSHOT_KEY } from "../xbox/sync.ts";
import type { RouteHandler } from "./handler.ts";
import { error, hasQuery, json } from "./respond.ts";

// openxbl's free plan allows 150 requests an hour; two minutes keeps the live check well inside it
const TTL_SECONDS = 2 * 60;

export const gamingActivity: RouteHandler = async (request, env) => {
  if (hasQuery(request)) {
    return error(400, "query parameters are not supported");
  }

  try {
    const [snapshot, presence] = await Promise.all([
      readOrSync(env),
      livePresence(env),
    ]);
    const playing =
      presence === null ? null : toPlaying(presence, snapshot.recent);
    return json(
      toActivity(snapshot, playing) satisfies GamingActivity,
      200,
      TTL_SECONDS,
    );
  } catch (err) {
    if (err instanceof XboxError) {
      console.error(`xbox ${err.kind}: ${err.message}`, err.cause);
      return error(503, "xbox is unavailable");
    }
    if (err instanceof ZodError) {
      console.error("unexpected openxbl response", err.issues);
      return error(502, "unexpected response from openxbl");
    }
    console.error("gaming activity failed", err);
    return error(500, "internal error");
  }
};

// the cron fills kv in production; previews, local dev and fresh deploys sync on demand
async function readOrSync(env: Env): Promise<XboxSnapshot> {
  const result = XboxSnapshot.safeParse(
    await env.CACHE.get(XBOX_SNAPSHOT_KEY, "json"),
  );
  return result.success ? result.data : syncXbox(env);
}

// optional: without presence the widget still shows recent games, just no "playing" badge
async function livePresence(env: Env): Promise<Presence | null> {
  try {
    return await getPresence(env);
  } catch (err) {
    // openxbl sends occasional 429s even with quota left; that's expected, not an error
    const log =
      err instanceof XboxError && err.kind === "rate-limited"
        ? console.warn
        : console.error;
    log("xbox presence check failed", err);
    return null;
  }
}
