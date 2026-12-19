import { STATUS_KEY, type StoredStatus } from "@vishgupta/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeEnv } from "../test/env.ts";
import { status, toStatus } from "./status.ts";

const ROUTE_URL = "https://vishgupta.com/api/status";
const ctx = {} as ExecutionContext;
const NOW = new Date("2026-12-19T15:00:00.000Z");

function stored(presence: StoredStatus["presence"], checkedHoursAgo: number): StoredStatus {
  return {
    presence,
    since: "2026-12-19T09:00:00.000Z",
    checkedAt: new Date(NOW.getTime() - checkedHoursAgo * 60 * 60 * 1000).toISOString(),
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("toStatus", () => {
  it("shows how long i've been working", () => {
    expect(toStatus(stored("work", 1), NOW)).toEqual({
      presence: "work",
      since: "2026-12-19T09:00:00.000Z",
    });
  });

  it.each(["free", "busy", "away"] as const)("keeps the start time private when %s", (presence) => {
    expect(toStatus(stored(presence, 1), NOW)).toEqual({ presence, since: null });
  });

  it("still trusts a long focus while the phone keeps checking in", () => {
    expect(toStatus(stored("away", 5.9), NOW).presence).toBe("away");
  });

  it("shows nothing once the phone has been quiet for six hours", () => {
    expect(toStatus(stored("work", 6.1), NOW)).toEqual({ presence: null, since: null });
  });
});

describe("status", () => {
  it("serves the stored status for a minute", async () => {
    vi.useFakeTimers({ now: NOW });
    const { env } = fakeEnv({}, { [STATUS_KEY]: JSON.stringify(stored("busy", 1)) });
    const response = await status(new Request(ROUTE_URL), env, ctx);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=60");
    expect(await response.json()).toEqual({ presence: "busy", since: null });
  });

  it("shows nothing before the phone has ever reported", async () => {
    const response = await status(new Request(ROUTE_URL), fakeEnv().env, ctx);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ presence: null, since: null });
  });

  it("shows nothing, and logs, when the stored value is broken", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { env } = fakeEnv({}, { [STATUS_KEY]: "{" });
    const response = await status(new Request(ROUTE_URL), env, ctx);
    expect(await response.json()).toEqual({ presence: null, since: null });
    expect(log).toHaveBeenCalledOnce();
  });

  it("rejects query strings", async () => {
    const response = await status(new Request(`${ROUTE_URL}?x=1`), fakeEnv().env, ctx);
    expect(response.status).toBe(400);
  });
});
