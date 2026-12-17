import { describe, expect, it } from "vitest";
import { galleryEntry } from "../test/photos.ts";
import { toPhotos, toSources } from "./map.ts";

const ORIGIN = "https://img.vishgupta.com";

function widths(width: number) {
  return toSources(ORIGIN, galleryEntry({ width })).map(
    (source) => source.width,
  );
}

describe("toSources", () => {
  it.each([
    {
      why: "caps a large photo at 2560",
      width: 4284,
      expected: [640, 960, 1280, 1920, 2560],
    },
    {
      why: "ends a small photo at its own width",
      width: 720,
      expected: [640, 720],
    },
    {
      why: "doesn't repeat a standard width",
      width: 1280,
      expected: [640, 960, 1280],
    },
    {
      why: "uses only the original for a tiny photo",
      width: 500,
      expected: [500],
    },
  ])("$why", ({ width, expected }) => {
    expect(widths(width)).toEqual(expected);
  });

  it("builds resizing urls on the image origin", () => {
    expect(toSources(ORIGIN, galleryEntry({ width: 640 }))[0]?.url).toBe(
      "https://img.vishgupta.com/cdn-cgi/image/width=640,format=auto/website01.jpeg",
    );
  });
});

describe("toPhotos", () => {
  it("leaves out hidden photos", () => {
    const entries = [
      galleryEntry(),
      galleryEntry({ file: "website02.jpeg", hidden: true }),
    ];
    expect(toPhotos(entries, ORIGIN).map((photo) => photo.id)).toEqual([
      "website01",
    ]);
  });

  it("keeps the focus point", () => {
    const [photo] = toPhotos(
      [galleryEntry({ focus: { x: 30, y: 40 } })],
      ORIGIN,
    );
    expect(photo?.focus).toEqual({ x: 30, y: 40 });
  });
});
