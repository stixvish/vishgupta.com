import type { NowPlaying } from "@vishgupta/shared";
import { ZodError } from "zod";
import { SpotifyError } from "../spotify/errors.ts";
import { getNowPlaying } from "../spotify/now-playing.ts";
import type { RouteHandler } from "./handler.ts";
import { error, hasQuery, json } from "./respond.ts";

const MAX_TTL_SECONDS = 30;
const MIN_TTL_SECONDS = 5;
// spotify takes a moment to report the next song
const SONG_END_BUFFER_SECONDS = 2;

// used when a quota error arrives without retry-after
const DEFAULT_QUOTA_BLOCK_SECONDS = 60 * 60;
const MIN_KV_TTL_SECONDS = 60;
const BLOCKED_UNTIL_KEY = "spotify:blocked-until";

export const nowPlaying: RouteHandler = async (request, env) => {
  // each distinct query string is a separate cache entry, and so a fresh spotify call
  if (hasQuery(request)) {
    return error(400, "query parameters are not supported");
  }

  const blockedUntil = Number(await env.CACHE.get(BLOCKED_UNTIL_KEY));
  if (blockedUntil > Date.now()) {
    return error(
      503,
      "spotify quota exceeded",
      Math.ceil((blockedUntil - Date.now()) / 1000),
    );
  }

  try {
    const data = await getNowPlaying(env);
    if (data === null) {
      return error(404, "nothing played yet");
    }
    return json(data, 200, ttlFor(data));
  } catch (err) {
    if (err instanceof SpotifyError) {
      console.error(`spotify ${err.kind}: ${err.message}`);
      if (err.kind === "quota-exceeded") {
        await blockSpotify(
          env,
          err.retryAfterSeconds ?? DEFAULT_QUOTA_BLOCK_SECONDS,
        );
      }
      return error(503, "spotify is unavailable", err.retryAfterSeconds);
    }
    if (err instanceof ZodError) {
      console.error("unexpected spotify response", err.issues);
      return error(502, "unexpected response from spotify");
    }
    console.error("now playing failed", err);
    return error(500, "internal error");
  }
};

// cache until the song ends (plus a buffer), within the floor and the cap
export function ttlFor(data: NowPlaying): number {
  if (data.status !== "playing") {
    return MAX_TTL_SECONDS;
  }
  const remainingMs = data.track.durationMs - data.progressMs;
  const seconds = Math.ceil(remainingMs / 1000) + SONG_END_BUFFER_SECONDS;
  return Math.min(MAX_TTL_SECONDS, Math.max(MIN_TTL_SECONDS, seconds));
}

async function blockSpotify(env: Env, seconds: number): Promise<void> {
  await env.CACHE.put(BLOCKED_UNTIL_KEY, String(Date.now() + seconds * 1000), {
    expirationTtl: Math.max(MIN_KV_TTL_SECONDS, seconds),
  });
}
