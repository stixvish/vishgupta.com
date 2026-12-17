import { describe, expect, it } from "vitest";
import { galleryEntry } from "../test/photos.ts";
import { toPhotos } from "./map.ts";

const ORIGIN = "https://img.vishgupta.com";

describe("toPhotos", () => {
  it("points at the original on the image origin", () => {
    const [photo] = toPhotos([galleryEntry()], ORIGIN);
    expect(photo?.url).toBe("https://img.vishgupta.com/website01.jpeg");
  });

  it("leaves out hidden photos", () => {
    const entries = [
      galleryEntry(),
      galleryEntry({ file: "website02.jpeg", hidden: true }),
    ];
    expect(toPhotos(entries, ORIGIN).map((photo) => photo.id)).toEqual([
      "website01",
    ]);
  });

  it("keeps the size and focus point", () => {
    const [photo] = toPhotos(
      [galleryEntry({ focus: { x: 30, y: 40 } })],
      ORIGIN,
    );
    expect(photo).toMatchObject({
      width: 3024,
      height: 4032,
      focus: { x: 30, y: 40 },
    });
  });
});
