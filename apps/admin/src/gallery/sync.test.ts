import type { SyncedPhoto } from "@vishgupta/shared";
import { describe, expect, it } from "vitest";
import { unusedFiles } from "./sync.ts";

function stored(id: string, file: string): SyncedPhoto {
  return {
    id,
    masterId: `${id}-master`,
    file,
    width: 1536,
    height: 2048,
    addedAt: "2026-12-01T00:00:00.000Z",
  };
}

describe("unusedFiles", () => {
  it("deletes a file no photo uses any more", () => {
    expect(unusedFiles([stored("a1", "one.jpg")], ["two.jpg"])).toEqual(["one.jpg"]);
  });

  it("keeps a file another album entry still uses", () => {
    expect(unusedFiles([stored("a1", "one.jpg")], ["one.jpg"])).toEqual([]);
  });

  it("lists a shared file once when every entry using it is removed", () => {
    const removed = [stored("a1", "one.jpg"), stored("a2", "one.jpg")];
    expect(unusedFiles(removed, [])).toEqual(["one.jpg"]);
  });
});
