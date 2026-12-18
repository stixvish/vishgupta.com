import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "./index.ts";

const SYNCED = JSON.stringify({
  syncToken: "token",
  photos: [
    {
      id: "a1",
      masterId: "m1",
      file: `${"a".repeat(32)}.jpg`,
      width: 1536,
      height: 2048,
      addedAt: "2026-12-01T00:00:00.000Z",
    },
  ],
});

function withContent(entries: Record<string, string>): Env {
  const content = { get: async (key: string) => entries[key] ?? null };
  return { ...env, CONTENT: content, IMAGES_ORIGIN: "https://img.vishgupta.com" } as unknown as Env;
}

const GALLERY_URL = "http://localhost:8788/api/gallery";

const env = {
  ACCESS_TEAM_DOMAIN: "https://test.cloudflareaccess.com",
  ACCESS_AUD: "test",
} as unknown as Env;

afterEach(() => vi.restoreAllMocks());

describe("admin worker", () => {
  it("refuses requests without an access token", async () => {
    const response = await worker.fetch(new Request("https://admin.vishgupta.com/api/health"), env);
    expect(response.status).toBe(403);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("answers locally without one", async () => {
    const response = await worker.fetch(new Request("http://localhost:8788/api/health"), env);
    expect(response.status).toBe(200);
  });
});

it("lists the synced photos with their edits", async () => {
  const response = await worker.fetch(
    new Request(GALLERY_URL),
    withContent({ "gallery:synced": SYNCED, "gallery:edits": '{"a1":{"alt":"A lake"}}' }),
  );
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const body = (await response.json()) as { photos: { id: string }[]; edits: unknown };
  expect(body.photos.map((photo) => photo.id)).toEqual(["a1"]);
  expect(body.edits).toEqual({ a1: { alt: "A lake" } });
});

it("lists nothing before the first sync", async () => {
  const response = await worker.fetch(new Request(GALLERY_URL), withContent({}));
  expect(await response.json()).toEqual({ photos: [], edits: {} });
});

it("refuses to show broken edits as empty", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const response = await worker.fetch(
    new Request(GALLERY_URL),
    withContent({ "gallery:synced": SYNCED, "gallery:edits": "{" }),
  );
  expect(response.status).toBe(500);
});
