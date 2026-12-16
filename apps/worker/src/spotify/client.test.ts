import { afterEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import { fakeEnv } from "../test/env.ts";
import { getCurrentlyPlaying, getPlaylistName } from "./client.ts";
import { SpotifyError } from "./errors.ts";

const ACCESS_TOKEN_KEY = "spotify:access-token";

// a cached token means getAccessToken never calls fetch, so the stub only sees api calls
function setup() {
  return fakeEnv({ [ACCESS_TOKEN_KEY]: "access-token" });
}

function stubFetch(response: Response) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(response);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getCurrentlyPlaying", () => {
  it("returns null when nothing is playing", async () => {
    stubFetch(new Response(null, { status: 204 }));
    await expect(getCurrentlyPlaying(setup().env)).resolves.toBeNull();
  });

  it("parses a playing response", async () => {
    stubFetch(
      Response.json({
        is_playing: true,
        progress_ms: 1_000,
        currently_playing_type: "track",
        context: null,
        item: {},
      }),
    );
    await expect(getCurrentlyPlaying(setup().env)).resolves.toMatchObject({
      is_playing: true,
      progress_ms: 1_000,
    });
  });

  it("rejects a response that doesn't match the schema", async () => {
    stubFetch(Response.json({ unexpected: true }));
    await expect(getCurrentlyPlaying(setup().env)).rejects.toBeInstanceOf(
      ZodError,
    );
  });

  it("forgets the access token on 401", async () => {
    const { env, store } = setup();
    stubFetch(new Response(null, { status: 401 }));
    await expect(getCurrentlyPlaying(env)).rejects.toMatchObject({
      kind: "auth",
    });
    expect(store.has(ACCESS_TOKEN_KEY)).toBe(false);
  });

  it("reports an exceeded quota with its retry time", async () => {
    stubFetch(
      Response.json(
        { error: { status: 429, reason: "QUOTA_EXCEEDED" } },
        { status: 429, headers: { "Retry-After": "3600" } },
      ),
    );
    await expect(getCurrentlyPlaying(setup().env)).rejects.toMatchObject({
      kind: "quota-exceeded",
      retryAfterSeconds: 3600,
    });
  });

  it("reports a plain rate limit", async () => {
    stubFetch(
      Response.json(
        { error: { status: 429 } },
        { status: 429, headers: { "Retry-After": "5" } },
      ),
    );
    await expect(getCurrentlyPlaying(setup().env)).rejects.toMatchObject({
      kind: "rate-limited",
      retryAfterSeconds: 5,
    });
  });

  it("treats a 429 without a json body as a rate limit", async () => {
    stubFetch(new Response("slow down", { status: 429 }));
    await expect(getCurrentlyPlaying(setup().env)).rejects.toMatchObject({
      kind: "rate-limited",
    });
  });

  it("reports server errors as unavailable", async () => {
    stubFetch(new Response(null, { status: 503 }));
    await expect(getCurrentlyPlaying(setup().env)).rejects.toMatchObject({
      kind: "unavailable",
    });
  });

  it("reports network failures as unavailable", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      new TypeError("network down"),
    );
    const error = await getCurrentlyPlaying(setup().env).catch(
      (err: unknown) => err,
    );
    expect(error).toBeInstanceOf(SpotifyError);
    expect(error).toMatchObject({ kind: "unavailable" });
  });
});

describe("getPlaylistName", () => {
  it.each([403, 404])(
    "returns null for an unreadable playlist (%i)",
    async (status) => {
      stubFetch(new Response(null, { status }));
      await expect(getPlaylistName(setup().env, "p1")).resolves.toBeNull();
    },
  );

  it("returns the name of a readable playlist", async () => {
    stubFetch(Response.json({ name: "Road Trip" }));
    await expect(getPlaylistName(setup().env, "p1")).resolves.toBe("Road Trip");
  });
});
