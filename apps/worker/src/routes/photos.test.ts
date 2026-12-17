import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeEnv } from "../test/env.ts";
import { GALLERY_KEY, photos } from "./photos.ts";

const ROUTE_URL = "https://vishgupta.com/api/photos";
const ctx = {} as ExecutionContext;

const visible = {
  file: "website01.jpeg",
  alt: "A lake at dusk",
  width: 3024,
  height: 4032,
};
const hidden = { ...visible, file: "website02.jpeg", hidden: true };

function withGallery(value: string) {
  return fakeEnv({}, { [GALLERY_KEY]: value }).env;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("photos", () => {
  it("serves visible photos for ten minutes", async () => {
    const response = await photos(
      new Request(ROUTE_URL),
      withGallery(JSON.stringify([visible, hidden])),
      ctx,
    );
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=600");
    const body = (await response.json()) as { photos: { id: string }[] };
    expect(body.photos.map((photo) => photo.id)).toEqual(["website01"]);
  });

  it.each([
    { why: "the gallery is missing", env: () => fakeEnv().env },
    { why: "the gallery isn't valid json", env: () => withGallery("[{") },
    {
      why: "the gallery breaks the schema",
      env: () => withGallery(JSON.stringify([{ ...visible, alt: "" }])),
    },
  ])("fails when $why", async ({ env }) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await photos(new Request(ROUTE_URL), env(), ctx);
    expect(response.status).toBe(500);
    expect(log).toHaveBeenCalledOnce();
  });

  it("names the broken entry in the log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await photos(
      new Request(ROUTE_URL),
      withGallery(
        JSON.stringify([
          visible,
          { ...visible, file: "website03.jpeg", alt: "" },
        ]),
      ),
      ctx,
    );
    expect(String(log.mock.calls[0]?.[0])).toContain("[1].alt");
  });

  it("rejects query strings", async () => {
    const response = await photos(
      new Request(`${ROUTE_URL}?x=1`),
      fakeEnv().env,
      ctx,
    );
    expect(response.status).toBe(400);
  });
});
