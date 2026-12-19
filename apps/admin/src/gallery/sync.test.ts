import { GALLERY_SYNCED_KEY, type SyncedGallery, type SyncedPhoto } from "@vishgupta/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchChanges, resolveAlbum } from "../icloud/client.ts";
import type { LooseRecord } from "../icloud/schemas.ts";
import { asset, master, OWNER } from "../test/records.ts";
import { syncAlbum, unusedFiles } from "./sync.ts";

// the sync talks to icloud through these two; everything else in the client stays real
vi.mock("../icloud/client.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../icloud/client.ts")>()),
  resolveAlbum: vi.fn(),
  fetchChanges: vi.fn(),
}));

// the smallest jpeg the strip and size readers accept: a frame header, a scan and the end marker
function jpeg(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    0x03,
    0x01,
    0x22,
    0x00,
    0x02,
    0x11,
    0x01,
    0x03,
    0x11,
    0x01,
    0xff,
    0xda,
    0x00,
    0x03,
    0x01,
    0x12,
    0x34,
    0xff,
    0xd9,
  ]);
}

// the album as icloud reports it, and whether it changed since the last sync token
let album: LooseRecord[];
let changed: boolean;
// downloads that fail, by url
let failing: Set<string>;

let content: Map<string, string>;
let photos: Map<string, Uint8Array>;
let deleted: string[];
let converted: number;
let env: Env;

function stored(): SyncedGallery {
  return JSON.parse(content.get(GALLERY_SYNCED_KEY) ?? "null");
}

function photo(n: number): LooseRecord[] {
  return [master(`m${n}`), asset(`a${n}`, `m${n}`, { addedDate: Date.UTC(2026, 11, n) })];
}

beforeEach(() => {
  album = [];
  changed = false;
  failing = new Set();
  content = new Map();
  photos = new Map();
  deleted = [];
  converted = 0;

  env = {
    CONTENT: {
      get: async (key: string) => content.get(key) ?? null,
      put: async (key: string, value: string) => {
        content.set(key, value);
      },
    },
    PHOTOS: {
      put: async (key: string, value: Uint8Array) => {
        photos.set(key, value);
      },
      delete: async (key: string) => {
        deleted.push(key);
        photos.delete(key);
      },
    },
    // the binding turns anything into an upright 800 x 600 jpeg
    IMAGES: {
      input: () => {
        const chain = {
          transform: () => chain,
          output: async () => {
            converted += 1;
            return { image: () => new Response(jpeg(800, 600)).body };
          },
        };
        return chain;
      },
    },
  } as unknown as Env;

  vi.mocked(resolveAlbum).mockResolvedValue({
    token: "album",
    accessToken: "access",
    partition: "https://p00-ckdatabasews.icloud.com",
    zoneID: { zoneName: "zone", ownerRecordName: OWNER },
    ownerId: OWNER,
  });
  // with a token it's the "anything new?" check; without one it lists the whole album
  vi.mocked(fetchChanges).mockImplementation(async (_session, token) =>
    token === null
      ? { records: album, syncToken: "listed", moreComing: false }
      : { records: changed ? album : [], syncToken: "checked", moreComing: false },
  );
  vi.stubGlobal("fetch", async (url: string) =>
    failing.has(url) ? new Response(null, { status: 503 }) : new Response(jpeg(300, 400)),
  );
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("syncAlbum", () => {
  it("stores new photos, stripped and measured, and keeps the token once it's done", async () => {
    album = [...photo(1), ...photo(2)];
    await syncAlbum(env);

    const gallery = stored();
    expect(gallery.syncToken).toBe("listed");
    expect(gallery.photos.map((each) => each.id)).toEqual(["a2", "a1"]);
    expect(gallery.photos[0]).toMatchObject({ width: 300, height: 400 });
    expect(photos.size).toBe(2);
  });

  it("does nothing when the album hasn't changed", async () => {
    album = photo(1);
    await syncAlbum(env);
    const before = content.get(GALLERY_SYNCED_KEY);

    await syncAlbum(env);
    expect(content.get(GALLERY_SYNCED_KEY)).toBe(before);
    expect(vi.mocked(fetchChanges)).toHaveBeenLastCalledWith(expect.anything(), "listed");
  });

  it("deletes the file of a photo that left the album", async () => {
    album = [...photo(1), ...photo(2)];
    await syncAlbum(env);
    const gone = stored().photos.find((each) => each.id === "a2")?.file;

    album = photo(1);
    changed = true;
    await syncAlbum(env);
    expect(deleted).toEqual([gone]);
    expect(stored().photos.map((each) => each.id)).toEqual(["a1"]);
  });

  it("keeps a file another album entry still uses", async () => {
    // the same photo added twice: two entries, one image, one file
    album = [master("m1"), asset("a1", "m1"), asset("a2", "m1")];
    await syncAlbum(env);
    expect(photos.size).toBe(1);

    album = [master("m1"), asset("a1", "m1")];
    changed = true;
    await syncAlbum(env);
    expect(deleted).toEqual([]);
    expect(photos.size).toBe(1);
  });

  it("changes nothing when part of the listing can't be read", async () => {
    album = [...photo(1), ...photo(2)];
    await syncAlbum(env);
    const before = content.get(GALLERY_SYNCED_KEY);

    // the second photo's image record comes back in a shape the sync doesn't know
    album = [
      ...photo(1),
      { recordName: "m2", recordType: "CPLMaster", fields: {} },
      asset("a2", "m2"),
    ];
    changed = true;
    await expect(syncAlbum(env)).rejects.toThrow("didn't match the expected format");
    expect(deleted).toEqual([]);
    expect(content.get(GALLERY_SYNCED_KEY)).toBe(before);
  });

  it("adds ten photos a run, and only keeps the token once all are in", async () => {
    album = Array.from({ length: 12 }, (_, i) => photo(i + 1)).flat();

    await syncAlbum(env);
    expect(stored().photos).toHaveLength(10);
    expect(stored().syncToken).toBeNull();

    await syncAlbum(env);
    expect(stored().photos).toHaveLength(12);
    expect(stored().syncToken).toBe("listed");
  });

  it("tries a failed download again next run, without holding up the others", async () => {
    album = [...photo(1), ...photo(2)];
    failing.add("https://example.com/m2-med");

    await syncAlbum(env);
    expect(stored().photos.map((each) => each.id)).toEqual(["a1"]);
    expect(stored().syncToken).toBeNull();

    failing.clear();
    await syncAlbum(env);
    expect(stored().photos.map((each) => each.id)).toEqual(["a2", "a1"]);
    expect(stored().syncToken).toBe("listed");
  });

  it("converts a heic original and measures the converted file", async () => {
    album = [master("m1", { medium: false }), asset("a1", "m1")];
    await syncAlbum(env);

    expect(converted).toBe(1);
    expect(stored().photos[0]).toMatchObject({ width: 800, height: 600 });
  });
});

function synced(id: string, file: string): SyncedPhoto {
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
    expect(unusedFiles([synced("a1", "one.jpg")], ["two.jpg"])).toEqual(["one.jpg"]);
  });

  it("keeps a file another album entry still uses", () => {
    expect(unusedFiles([synced("a1", "one.jpg")], ["one.jpg"])).toEqual([]);
  });

  it("lists a shared file once when every entry using it is removed", () => {
    const removed = [synced("a1", "one.jpg"), synced("a2", "one.jpg")];
    expect(unusedFiles(removed, [])).toEqual(["one.jpg"]);
  });
});
