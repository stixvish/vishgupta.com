import { afterEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import { fakeEnv } from "../test/env.ts";
import { body, title } from "../test/xbox.ts";
import { getAccountSettings, getPresence, getTitles } from "./client.ts";
import { XboxError } from "./errors.ts";

function stubFetch(response: Response) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(response);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("openxbl client", () => {
  it("sends the key in the openxbl header", async () => {
    const spy = stubFetch(Response.json(body({ titles: [] })));
    await getTitles(fakeEnv().env);
    const init = spy.mock.calls[0]?.[1];
    expect(new Headers(init?.headers).get("X-Authorization")).toBe(
      "openxbl-key",
    );
  });

  it("reads title history from the player endpoint", async () => {
    const spy = stubFetch(Response.json(body({ titles: [title()] })));
    await expect(getTitles(fakeEnv().env)).resolves.toHaveLength(1);
    expect(String(spy.mock.calls[0]?.[0])).toBe(
      "https://api.xbl.io/v2/player/titleHistory",
    );
  });

  it("treats missing devices as offline", async () => {
    stubFetch(
      Response.json(
        body({ state: "Offline", lastSeen: { titleName: "Madden NFL 27" } }),
      ),
    );
    await expect(getPresence(fakeEnv().env)).resolves.toEqual({
      state: "Offline",
      devices: [],
    });
  });

  it("rejects an account without users", async () => {
    stubFetch(Response.json(body({ profileUsers: [] })));
    await expect(getAccountSettings(fakeEnv().env)).rejects.toBeInstanceOf(
      ZodError,
    );
  });

  it.each([
    { status: 401, kind: "auth" },
    { status: 403, kind: "auth" },
    { status: 429, kind: "rate-limited" },
    { status: 500, kind: "unavailable" },
  ])("maps $status to $kind", async ({ status, kind }) => {
    stubFetch(new Response(null, { status }));
    await expect(getPresence(fakeEnv().env)).rejects.toMatchObject({ kind });
  });

  it("reports network failures as unavailable", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      new TypeError("network down"),
    );
    const error = await getPresence(fakeEnv().env).catch((err: unknown) => err);
    expect(error).toBeInstanceOf(XboxError);
    expect(error).toMatchObject({ kind: "unavailable" });
  });
});
