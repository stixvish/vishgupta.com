import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeEnv } from "../test/env.ts";
import { lastDays, statsBody, summariesBody, userBody } from "../test/wakatime.ts";
import type { CodingStats } from "../wakatime/map.ts";
import { CODING_STATS_KEY } from "../wakatime/sync.ts";
import { codingActivity } from "./coding-activity.ts";

const ROUTE_URL = "https://vishgupta.com/api/coding-activity";
const ctx = {} as ExecutionContext;

const stored: CodingStats = {
  week: { totalSeconds: 3_600, dailyAverageSeconds: 1_800, languages: [] },
  days: [],
  syncedAt: "2026-12-16T12:00:00.000Z",
};

interface Handlers {
  stats?: () => Response;
  summaries?: () => Response;
  user?: () => Response;
}

// answers each wakatime endpoint separately; functions, because a response body can only be read once
function stubWakaTime(handlers: Handlers) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    const handler = pathname.endsWith("/stats/last_7_days")
      ? handlers.stats
      : pathname.endsWith("/summaries")
        ? handlers.summaries
        : pathname.endsWith("/users/current")
          ? handlers.user
          : undefined;
    if (handler === undefined) {
      throw new Error(`unexpected fetch to ${pathname}`);
    }
    return handler();
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("codingActivity", () => {
  it("serves stored stats with a live last active time", async () => {
    const { env } = fakeEnv({ [CODING_STATS_KEY]: JSON.stringify(stored) });
    const spy = stubWakaTime({
      user: () => Response.json(userBody("2026-12-16T21:40:31Z")),
    });
    const response = await codingActivity(new Request(ROUTE_URL), env, ctx);
    await expect(response.json()).resolves.toEqual({
      ...stored,
      lastActiveAt: "2026-12-16T21:40:31Z",
    });
    expect(spy).toHaveBeenCalledOnce();
  });

  it("hides the indicator when the live check fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { env } = fakeEnv({ [CODING_STATS_KEY]: JSON.stringify(stored) });
    stubWakaTime({ user: () => new Response(null, { status: 500 }) });
    const response = await codingActivity(new Request(ROUTE_URL), env, ctx);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      lastActiveAt: null,
    });
  });

  it("syncs on demand when nothing is stored", async () => {
    const { env, store } = fakeEnv();
    stubWakaTime({
      stats: () => Response.json(statsBody()),
      summaries: () => Response.json(summariesBody(lastDays(30))),
      user: () => Response.json(userBody(null)),
    });
    const response = await codingActivity(new Request(ROUTE_URL), env, ctx);
    expect(response.status).toBe(200);
    expect(store.has(CODING_STATS_KEY)).toBe(true);
  });

  it("reports wakatime being unavailable when the sync fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubWakaTime({
      stats: () => Response.json({}, { status: 202 }),
      summaries: () => Response.json(summariesBody(lastDays(30))),
      user: () => Response.json(userBody(null)),
    });
    const response = await codingActivity(new Request(ROUTE_URL), fakeEnv().env, ctx);
    expect(response.status).toBe(503);
  });

  it("reports a response that changed shape as a bad gateway, not an outage", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubWakaTime({
      stats: () => Response.json({ data: { unexpected: true } }),
      summaries: () => Response.json(summariesBody(lastDays(30))),
      user: () => Response.json(userBody(null)),
    });
    const response = await codingActivity(new Request(ROUTE_URL), fakeEnv().env, ctx);
    expect(response.status).toBe(502);
  });

  it("rejects query strings", async () => {
    const response = await codingActivity(new Request(`${ROUTE_URL}?x=1`), fakeEnv().env, ctx);
    expect(response.status).toBe(400);
  });
});
