import { GALLERY_EDITS_KEY, GALLERY_SYNCED_KEY } from "@vishgupta/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeEnv } from "../test/env.ts";
import { photos } from "./photos.ts";

const ROUTE_URL = "https://vishgupta.com/api/photos";
const ctx = {} as ExecutionContext;
const HASH = "a".repeat(32);

const photo = {
  id: "a1",
  masterId: "m1",
  file: `${HASH}.jpg`,
  width: 1536,
  height: 2048,
  addedAt: "2026-12-01T00:00:00.000Z",
};
const SYNCED = JSON.stringify({ syncToken: "token", photos: [photo] });
const EDITS = JSON.stringify({ a1: { alt: "A lake at dusk" } });

function withContent(entries: Record<string, string>) {
  return fakeEnv({}, entries).env;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("photos", () => {
  it("serves photos with alt text for ten minutes", async () => {
    const env = withContent({ [GALLERY_SYNCED_KEY]: SYNCED, [GALLERY_EDITS_KEY]: EDITS });
    const response = await photos(new Request(ROUTE_URL), env, ctx);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=600");
    const body = (await response.json()) as { photos: { id: string }[] };
    expect(body.photos.map((listed) => listed.id)).toEqual([HASH]);
  });

  it("serves an empty list before any edits exist", async () => {
    const env = withContent({ [GALLERY_SYNCED_KEY]: SYNCED });
    const response = await photos(new Request(ROUTE_URL), env, ctx);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ photos: [] });
  });

  it.each<{ why: string; entries: Record<string, string> }>([
    { why: "the album hasn't synced", entries: { [GALLERY_EDITS_KEY]: EDITS } },
    { why: "the synced gallery isn't valid json", entries: { [GALLERY_SYNCED_KEY]: "{" } },
    {
      why: "the synced gallery breaks the schema",
      entries: {
        [GALLERY_SYNCED_KEY]: JSON.stringify({
          syncToken: null,
          photos: [{ ...photo, file: "x" }],
        }),
      },
    },
    {
      why: "the edits aren't valid json",
      entries: { [GALLERY_SYNCED_KEY]: SYNCED, [GALLERY_EDITS_KEY]: "{" },
    },
    {
      why: "the edits break the schema",
      entries: {
        [GALLERY_SYNCED_KEY]: SYNCED,
        [GALLERY_EDITS_KEY]: JSON.stringify({ a1: { alt: "" } }),
      },
    },
  ])("fails when $why", async ({ entries }) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await photos(new Request(ROUTE_URL), withContent(entries), ctx);
    expect(response.status).toBe(500);
    expect(log).toHaveBeenCalledOnce();
  });

  it("names the broken field in the log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = JSON.stringify({ syncToken: null, photos: [photo, { ...photo, file: "x" }] });
    await photos(new Request(ROUTE_URL), withContent({ [GALLERY_SYNCED_KEY]: broken }), ctx);
    expect(String(log.mock.calls[0]?.[0])).toContain("photos[1].file");
  });

  it("rejects query strings", async () => {
    const response = await photos(new Request(`${ROUTE_URL}?x=1`), fakeEnv().env, ctx);
    expect(response.status).toBe(400);
  });
});
