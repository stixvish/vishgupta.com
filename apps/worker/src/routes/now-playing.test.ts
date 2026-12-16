import type { NowPlaying } from "@vishgupta/shared";
import { describe, expect, it } from "vitest";
import { ttlFor } from "./now-playing.ts";

const track: NowPlaying["track"] = {
  name: "Song",
  url: "https://open.spotify.com/track/t1",
  artists: [
    { name: "Artist", url: "https://open.spotify.com/artist/a1", images: [] },
  ],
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

function playback(
  status: "playing" | "paused",
  remainingMs: number,
): NowPlaying {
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
    expect(
      ttlFor({ status: "recent", track, context: null, playedAt: FETCHED_AT }),
    ).toBe(30);
  });
});
