import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeEnv } from "../test/env.ts";
import { statsBody, summariesBody, userBody } from "../test/wakatime.ts";
import { getDailyTotals, getLastActiveAt, getWeekStats } from "./client.ts";
import { WakaTimeError } from "./errors.ts";

function stubFetch(response: Response) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(response);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getWeekStats", () => {
  it("returns stats that are up to date", async () => {
    stubFetch(Response.json(statsBody()));
    await expect(getWeekStats(fakeEnv().env)).resolves.toMatchObject({
      total_seconds: 61_939.966,
    });
  });

  it("sends the token as a bearer header", async () => {
    const spy = stubFetch(Response.json(statsBody()));
    await getWeekStats(fakeEnv().env);
    const init = spy.mock.calls[0]?.[1];
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer waka-token",
    );
  });

  it("is not ready while stats are calculating", async () => {
    stubFetch(Response.json({}, { status: 202 }));
    await expect(getWeekStats(fakeEnv().env)).rejects.toMatchObject({
      kind: "not-ready",
    });
  });

  it("is not ready when stats are out of date", async () => {
    stubFetch(Response.json(statsBody({ is_up_to_date: false })));
    await expect(getWeekStats(fakeEnv().env)).rejects.toMatchObject({
      kind: "not-ready",
    });
  });

  it.each([
    { status: 401, kind: "auth" },
    { status: 403, kind: "auth" },
    { status: 429, kind: "rate-limited" },
    { status: 302, kind: "rate-limited" },
    { status: 500, kind: "unavailable" },
  ])("maps $status to $kind", async ({ status, kind }) => {
    stubFetch(new Response(null, { status }));
    await expect(getWeekStats(fakeEnv().env)).rejects.toMatchObject({ kind });
  });

  it("reports network failures as unavailable", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      new TypeError("network down"),
    );
    const error = await getWeekStats(fakeEnv().env).catch(
      (err: unknown) => err,
    );
    expect(error).toBeInstanceOf(WakaTimeError);
    expect(error).toMatchObject({ kind: "unavailable" });
  });
});

describe("getDailyTotals", () => {
  it("asks for the last 30 days", async () => {
    const spy = stubFetch(Response.json(summariesBody(["2026-12-16"])));
    await getDailyTotals(fakeEnv().env);
    expect(String(spy.mock.calls[0]?.[0])).toContain("range=Last+30+Days");
  });
});

describe("getLastActiveAt", () => {
  it("returns the last heartbeat", async () => {
    stubFetch(Response.json(userBody("2026-12-16T21:40:31Z")));
    await expect(getLastActiveAt(fakeEnv().env)).resolves.toBe(
      "2026-12-16T21:40:31Z",
    );
  });

  it("returns null without heartbeats", async () => {
    stubFetch(Response.json(userBody(null)));
    await expect(getLastActiveAt(fakeEnv().env)).resolves.toBeNull();
  });
});
