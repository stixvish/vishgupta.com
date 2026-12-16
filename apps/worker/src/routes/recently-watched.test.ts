import type { RecentlyWatched } from "@vishgupta/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RECENTLY_WATCHED_KEY } from "../letterboxd/sync.ts";
import { fakeEnv } from "../test/env.ts";
import { diaryItem, feed } from "../test/letterboxd.ts";
import { recentlyWatched } from "./recently-watched.ts";

const URL = "https://vishgupta.com/api/recently-watched";
const ctx = {} as ExecutionContext;

const stored: RecentlyWatched = {
  entries: [],
  syncedAt: "2026-12-16T12:00:00.000Z",
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("recentlyWatched", () => {
  it("serves synced data without fetching", async () => {
    const { env } = fakeEnv({ [RECENTLY_WATCHED_KEY]: JSON.stringify(stored) });
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const response = await recentlyWatched(new Request(URL), env, ctx);
    expect(fetchSpy).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toEqual(stored);
  });

  it("syncs on demand when nothing is stored", async () => {
    const { env, store } = fakeEnv();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(feed(diaryItem())),
    );
    const response = await recentlyWatched(new Request(URL), env, ctx);
    expect(response.status).toBe(200);
    expect(store.has(RECENTLY_WATCHED_KEY)).toBe(true);
  });

  it("resyncs when the stored data no longer matches the contract", async () => {
    const { env } = fakeEnv({
      [RECENTLY_WATCHED_KEY]: JSON.stringify({ old: "shape" }),
    });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(feed()));
    await recentlyWatched(new Request(URL), env, ctx);
    expect(fetchSpy).toHaveBeenCalledOnce();
  });

  it("reports letterboxd being down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status: 500 }),
    );
    const response = await recentlyWatched(
      new Request(URL),
      fakeEnv().env,
      ctx,
    );
    expect(response.status).toBe(503);
  });

  it("rejects query strings", async () => {
    const response = await recentlyWatched(
      new Request(`${URL}?x=1`),
      fakeEnv().env,
      ctx,
    );
    expect(response.status).toBe(400);
  });
});
