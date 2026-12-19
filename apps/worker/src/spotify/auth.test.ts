import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeEnv } from "../test/env.ts";
import { getAccessToken } from "./auth.ts";
import { SpotifyError } from "./errors.ts";

const ACCESS_TOKEN_KEY = "spotify:access-token";
const REFRESH_TOKEN_KEY = "spotify:refresh-token";

// answers the token endpoint, and remembers the refresh token each call sent
function stubTokens(...responses: Response[]) {
  const sent: (string | null)[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
    sent.push(new URLSearchParams(String(init?.body)).get("refresh_token"));
    const response = responses.shift();
    if (response === undefined) {
      throw new Error("unexpected token request");
    }
    return response;
  });
  return sent;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getAccessToken", () => {
  it("uses the cached token without asking spotify", async () => {
    const sent = stubTokens();
    const { env } = fakeEnv({ [ACCESS_TOKEN_KEY]: "cached" });
    expect(await getAccessToken(env)).toBe("cached");
    expect(sent).toEqual([]);
  });

  it("refreshes with the original refresh token and caches the result", async () => {
    const sent = stubTokens(Response.json({ access_token: "fresh", expires_in: 3600 }));
    const { env, store } = fakeEnv();
    expect(await getAccessToken(env)).toBe("fresh");
    expect(sent).toEqual(["refresh-token"]);
    expect(store.get(ACCESS_TOKEN_KEY)).toBe("fresh");
  });

  it("keeps a refresh token spotify rotates to, and uses it from then on", async () => {
    const sent = stubTokens(
      Response.json({ access_token: "first", expires_in: 3600, refresh_token: "rotated" }),
      Response.json({ access_token: "second", expires_in: 3600 }),
    );
    const { env, store } = fakeEnv();
    await getAccessToken(env);
    expect(store.get(REFRESH_TOKEN_KEY)).toBe("rotated");

    // the access token expires; the next refresh must use the rotated token, not the original
    store.delete(ACCESS_TOKEN_KEY);
    await getAccessToken(env);
    expect(sent).toEqual(["refresh-token", "rotated"]);
  });

  it("reports a refused refresh as an auth error", async () => {
    stubTokens(new Response(null, { status: 400 }));
    await expect(getAccessToken(fakeEnv().env)).rejects.toSatisfy(
      (err) => err instanceof SpotifyError && err.kind === "auth",
    );
  });
});
