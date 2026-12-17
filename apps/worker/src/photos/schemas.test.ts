import { describe, expect, it } from "vitest";
import { Gallery, GalleryEntry } from "./schemas.ts";

const valid = {
  file: "website01.jpeg",
  alt: "A lake at dusk",
  width: 3024,
  height: 4032,
};

describe("GalleryEntry", () => {
  it("centres the focus and shows the photo by default", () => {
    expect(GalleryEntry.parse(valid)).toMatchObject({
      focus: { x: 50, y: 50 },
      hidden: false,
    });
  });

  it.each([
    { why: "empty alt text", entry: { ...valid, alt: "" } },
    {
      why: "a file name with spaces or capitals",
      entry: { ...valid, file: "Website 01.JPEG" },
    },
    {
      why: "a file that isn't an image",
      entry: { ...valid, file: "notes.txt" },
    },
    {
      why: "a focus outside 0-100",
      entry: { ...valid, focus: { x: 50, y: 120 } },
    },
    { why: "a fractional size", entry: { ...valid, width: 3024.5 } },
  ])("rejects $why", ({ entry }) => {
    expect(GalleryEntry.safeParse(entry).success).toBe(false);
  });
});

describe("Gallery", () => {
  it("rejects a file listed twice", () => {
    expect(Gallery.safeParse([valid, valid]).success).toBe(false);
  });
});
