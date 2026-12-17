import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeEnv } from "../test/env.ts";
import { body, home, madden, settings, title } from "../test/xbox.ts";
import { toSnapshot } from "../xbox/map.ts";
import { XBOX_SNAPSHOT_KEY } from "../xbox/sync.ts";
import { gamingActivity } from "./gaming-activity.ts";

const ROUTE_URL = "https://vishgupta.com/api/gaming-activity";
const ctx = {} as ExecutionContext;

const snapshot = toSnapshot(
  settings(),
  [title()],
  new Date("2026-12-17T06:00:00.000Z"),
);

interface Handlers {
  account?: () => Response;
  presence?: () => Response;
  titles?: () => Response;
}

function stubXbox(handlers: Handlers) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    const handler = pathname.endsWith("/v2/account")
      ? handlers.account
      : pathname.endsWith("/v2/presence")
        ? handlers.presence
        : pathname.endsWith("/v2/player/titleHistory")
          ? handlers.titles
          : undefined;
    if (handler === undefined) {
      throw new Error(`unexpected fetch to ${pathname}`);
    }
    return handler();
  });
}

function stored() {
  return fakeEnv({ [XBOX_SNAPSHOT_KEY]: JSON.stringify(snapshot) });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("gamingActivity", () => {
  it("combines the snapshot with what's playing now", async () => {
    const spy = stubXbox({ presence: () => Response.json(body(online())) });
    const response = await gamingActivity(
      new Request(ROUTE_URL),
      stored().env,
      ctx,
    );
    const data = (await response.json()) as {
      playing: { name: string } | null;
      profiles: unknown[];
    };
    expect(data.playing?.name).toBe("EA SPORTS Madden NFL 27");
    expect(data.profiles).toHaveLength(1);
    expect(spy).toHaveBeenCalledOnce();
  });

  it("still answers when the presence check fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubXbox({ presence: () => new Response(null, { status: 500 }) });
    const response = await gamingActivity(
      new Request(ROUTE_URL),
      stored().env,
      ctx,
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ playing: null });
  });

  it("only warns about rate limits", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    stubXbox({ presence: () => new Response(null, { status: 429 }) });
    await gamingActivity(new Request(ROUTE_URL), stored().env, ctx);
    expect(warn).toHaveBeenCalledOnce();
    expect(err).not.toHaveBeenCalled();
  });

  it("syncs on demand when nothing is stored", async () => {
    const { env, store } = fakeEnv();
    stubXbox({
      account: () =>
        Response.json(body({ profileUsers: [{ settings: settings() }] })),
      titles: () => Response.json(body({ titles: [title()] })),
      presence: () => Response.json(body({ state: "Offline" })),
    });
    const response = await gamingActivity(new Request(ROUTE_URL), env, ctx);
    expect(response.status).toBe(200);
    expect(store.has(XBOX_SNAPSHOT_KEY)).toBe(true);
  });

  it("reports xbox being unavailable when the sync fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubXbox({
      account: () => new Response(null, { status: 503 }),
      titles: () => Response.json(body({ titles: [] })),
      presence: () => Response.json(body({ state: "Offline" })),
    });
    const response = await gamingActivity(
      new Request(ROUTE_URL),
      fakeEnv().env,
      ctx,
    );
    expect(response.status).toBe(503);
  });

  it("rejects query strings", async () => {
    const response = await gamingActivity(
      new Request(`${ROUTE_URL}?x=1`),
      fakeEnv().env,
      ctx,
    );
    expect(response.status).toBe(400);
  });
});

function online() {
  return { state: "Online", devices: [{ titles: [home, madden] }] };
}
