import type { GalleryEdits, SyncedPhoto } from "@vishgupta/shared";
import { describe, expect, it } from "vitest";
import { listPhotos } from "./map.ts";

const ORIGIN = "https://img.vishgupta.com";

const HASH_A = "a".repeat(32);
const HASH_B = "b".repeat(32);

function synced(id: string, hash: string): SyncedPhoto {
  return {
    id,
    masterId: `${id}-master`,
    file: `${hash}.jpg`,
    width: 1536,
    height: 2048,
    addedAt: "2026-12-01T00:00:00.000Z",
  };
}

describe("listPhotos", () => {
  it("lists a photo with alt text under its file hash", () => {
    const photos = listPhotos([synced("a1", HASH_A)], { a1: { alt: "A lake at dusk" } }, ORIGIN);
    expect(photos).toEqual([
      {
        id: HASH_A,
        alt: "A lake at dusk",
        url: `https://img.vishgupta.com/${HASH_A}.jpg`,
        width: 1536,
        height: 2048,
        focus: { x: 50, y: 50 },
      },
    ]);
  });

  it.each<{ why: string; edits: GalleryEdits }>([
    { why: "no edit at all", edits: {} },
    { why: "an edit without alt text", edits: { a1: { focus: { x: 10, y: 20 } } } },
    { why: "an edit that hides it", edits: { a1: { alt: "A lake", hidden: true } } },
  ])("leaves out a photo with $why", ({ edits }) => {
    expect(listPhotos([synced("a1", HASH_A)], edits, ORIGIN)).toEqual([]);
  });

  it("uses the edit's focus point", () => {
    const edits = { a1: { alt: "A lake", focus: { x: 30, y: 70 } } };
    const [photo] = listPhotos([synced("a1", HASH_A)], edits, ORIGIN);
    expect(photo?.focus).toEqual({ x: 30, y: 70 });
  });

  it("keeps the order the sync stored", () => {
    const edits = { a1: { alt: "First" }, a2: { alt: "Second" } };
    const photos = listPhotos([synced("a1", HASH_A), synced("a2", HASH_B)], edits, ORIGIN);
    expect(photos.map((photo) => photo.alt)).toEqual(["First", "Second"]);
  });
});
