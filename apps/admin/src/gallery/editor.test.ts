import { describe, expect, it } from "vitest";
import { toEditorGallery } from "./editor.ts";

const HASH = "a".repeat(32);

describe("toEditorGallery", () => {
  it("adds a fixed-size thumbnail for each photo", () => {
    const photo = {
      id: "a1",
      masterId: "m1",
      file: `${HASH}.jpg`,
      width: 1536,
      height: 2048,
      addedAt: "2026-12-01T00:00:00.000Z",
    };
    const gallery = toEditorGallery(
      [photo],
      { a1: { alt: "A lake" } },
      "https://img.vishgupta.com",
    );
    expect(gallery).toEqual({
      photos: [
        {
          ...photo,
          thumbnail: `https://img.vishgupta.com/cdn-cgi/image/width=480,fit=scale-down,format=auto/${HASH}.jpg`,
          original: `https://img.vishgupta.com/${HASH}.jpg`,
        },
      ],
      edits: { a1: { alt: "A lake" } },
    });
  });
});
