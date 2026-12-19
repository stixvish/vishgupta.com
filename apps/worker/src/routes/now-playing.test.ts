import type { NowPlaying } from "@vishgupta/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import { SpotifyError } from "../spotify/errors.ts";
import { getNowPlaying } from "../spotify/now-playing.ts";
import { fakeEnv } from "../test/env.ts";
import { nowPlaying, ttlFor } from "./now-playing.ts";

// the route's own decisions are under test; what spotify says is played by this mock
vi.mock("../spotify/now-playing.ts", () => ({ getNowPlaying: vi.fn() }));

const ROUTE_URL = "https://vishgupta.com/api/now-playing";
const ctx = {} as ExecutionContext;
const BLOCKED_UNTIL_KEY = "spotify:blocked-until";

afterEach(() => {
  vi.restoreAllMocks();
});

const track: NowPlaying["track"] = {
  name: "Song",
  url: "https://open.spotify.com/track/t1",
  artists: [{ name: "Artist", url: "https://open.spotify.com/artist/a1", images: [] }],
  album: {
    name: "Album",
    url: "https://open.spotify.com/album/al1",
    images: [],
    totalTracks: 10,
  },
  durationMs: 180_000,
  trackNumber: 1,
  discNumber: 1,
};

const FETCHED_AT = "2026-12-16T00:00:00.000Z";

function playback(status: "playing" | "paused", remainingMs: number): NowPlaying {
  return {
    status,
    track,
    context: null,
    progressMs: track.durationMs - remainingMs,
    fetchedAt: FETCHED_AT,
  };
}

describe("ttlFor", () => {
  it.each([
    { why: "caps a song with plenty left", remainingMs: 120_000, ttl: 30 },
    { why: "reaches the cap exactly", remainingMs: 28_000, ttl: 30 },
    {
      why: "follows the song's end plus the buffer",
      remainingMs: 10_000,
      ttl: 12,
    },
    { why: "rounds partial seconds up", remainingMs: 9_001, ttl: 12 },
    { why: "never drops below the floor", remainingMs: 500, ttl: 5 },
    {
      why: "uses the floor when progress overshoots",
      remainingMs: -3_000,
      ttl: 5,
    },
  ])("$why", ({ remainingMs, ttl }) => {
    expect(ttlFor(playback("playing", remainingMs))).toBe(ttl);
  });

  it("caches paused playback for the full time", () => {
    expect(ttlFor(playback("paused", 10_000))).toBe(30);
  });

  it("caches the most recent track for the full time", () => {
    expect(ttlFor({ status: "recent", track, context: null, playedAt: FETCHED_AT })).toBe(30);
  });
});

describe("nowPlaying", () => {
  function quiet() {
    vi.spyOn(console, "error").mockImplementation(() => {});
  }

  it("serves the current track until the song is nearly over", async () => {
    vi.mocked(getNowPlaying).mockResolvedValueOnce(playback("playing", 10_000));
    const response = await nowPlaying(new Request(ROUTE_URL), fakeEnv().env, ctx);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=12");
  });

  it("says so when nothing has ever played", async () => {
    vi.mocked(getNowPlaying).mockResolvedValueOnce(null);
    const response = await nowPlaying(new Request(ROUTE_URL), fakeEnv().env, ctx);
    expect(response.status).toBe(404);
  });

  it("stops calling spotify after a quota error, until the block runs out", async () => {
    quiet();
    const { env, store } = fakeEnv();
    vi.mocked(getNowPlaying).mockRejectedValueOnce(
      new SpotifyError("quota-exceeded", "too many requests", 120),
    );

    const first = await nowPlaying(new Request(ROUTE_URL), env, ctx);
    expect(first.status).toBe(503);
    expect(first.headers.get("Retry-After")).toBe("120");
    expect(Number(store.get(BLOCKED_UNTIL_KEY))).toBeGreaterThan(Date.now());

    vi.mocked(getNowPlaying).mockClear();
    const second = await nowPlaying(new Request(ROUTE_URL), env, ctx);
    expect(second.status).toBe(503);
    expect(getNowPlaying).not.toHaveBeenCalled();
  });

  it("blocks for an hour when the quota error doesn't say how long", async () => {
    quiet();
    const { env, store } = fakeEnv();
    vi.mocked(getNowPlaying).mockRejectedValueOnce(new SpotifyError("quota-exceeded", "quota"));
    await nowPlaying(new Request(ROUTE_URL), env, ctx);
    const blockedFor = Number(store.get(BLOCKED_UNTIL_KEY)) - Date.now();
    expect(blockedFor).toBeGreaterThan(59 * 60 * 1000);
  });

  it.each<{ why: string; error: Error; status: number }>([
    { why: "spotify is down", error: new SpotifyError("unavailable", "down"), status: 503 },
    { why: "spotify's response changed shape", error: new ZodError([]), status: 502 },
    { why: "something else broke", error: new Error("bug"), status: 500 },
  ])("answers $status when $why, without blocking", async ({ error, status }) => {
    quiet();
    const { env, store } = fakeEnv();
    vi.mocked(getNowPlaying).mockRejectedValueOnce(error);
    const response = await nowPlaying(new Request(ROUTE_URL), env, ctx);
    expect(response.status).toBe(status);
    expect(store.has(BLOCKED_UNTIL_KEY)).toBe(false);
  });

  it("rejects query strings without calling spotify", async () => {
    vi.mocked(getNowPlaying).mockClear();
    const response = await nowPlaying(new Request(`${ROUTE_URL}?x=1`), fakeEnv().env, ctx);
    expect(response.status).toBe(400);
    expect(getNowPlaying).not.toHaveBeenCalled();
  });
});
