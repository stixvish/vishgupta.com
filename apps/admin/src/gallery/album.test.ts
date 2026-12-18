import { describe, expect, it } from "vitest";
import { type LooseRecord, Master } from "../icloud/schemas.ts";
import { chooseSource, toCandidates } from "./album.ts";

const OWNER = "_owner";
const NOW = new Date("2026-12-18T12:00:00.000Z");

function rendition(name: string) {
  return { value: { downloadURL: `https://example.com/${name}` } };
}

interface MasterOptions {
  itemType?: string;
  medium?: boolean;
  mediumFingerprint?: boolean;
  originalType?: string;
  owner?: string;
}

// an image record; by default a heic photo with a medium jpeg, like most iphone photos
function master(id: string, options: MasterOptions = {}) {
  const {
    itemType = "public.heic",
    medium = true,
    mediumFingerprint = true,
    originalType = itemType,
    owner = OWNER,
  } = options;
  return {
    recordName: id,
    recordType: "CPLMaster",
    created: { userRecordName: owner },
    fields: {
      itemType: { value: itemType },
      ...(medium ? { resJPEGMedRes: rendition(`${id}-med`) } : {}),
      ...(medium && mediumFingerprint ? { resJPEGMedFingerprint: { value: `${id}-med-fp` } } : {}),
      resOriginalRes: rendition(`${id}-orig`),
      resOriginalFingerprint: { value: `${id}-orig-fp` },
      resOriginalFileType: { value: originalType },
    },
  };
}

interface AssetOptions {
  owner?: string;
  hidden?: boolean;
  addedDate?: number;
}

// an album entry pointing at an image record
function asset(id: string, masterId: string, options: AssetOptions = {}) {
  const { owner = OWNER, hidden = false, addedDate } = options;
  return {
    recordName: id,
    recordType: "CPLAsset",
    created: { userRecordName: owner },
    fields: {
      masterRef: { value: { recordName: masterId } },
      ...(hidden ? { isHidden: { value: 1 } } : {}),
      ...(addedDate === undefined ? {} : { addedDate: { value: addedDate } }),
    },
  };
}

const list = (...records: LooseRecord[]) => toCandidates(records, OWNER, NOW);

describe("toCandidates", () => {
  it("uses the medium jpeg when apple made one", () => {
    const added = Date.parse("2026-12-01T09:30:00.000Z");
    const listing = list(master("m1"), asset("a1", "m1", { addedDate: added }));
    expect(listing).toEqual({
      candidates: [
        {
          id: "a1",
          masterId: "m1",
          fingerprint: "m1-med-fp",
          downloadTemplate: "https://example.com/m1-med",
          convert: false,
          addedAt: "2026-12-01T09:30:00.000Z",
        },
      ],
      skipped: [],
      unreadable: 0,
    });
  });

  it("uses an original jpeg as it is when there's no medium", () => {
    const listing = list(
      master("m1", { itemType: "public.jpeg", medium: false }),
      asset("a1", "m1"),
    );
    expect(listing.candidates).toEqual([
      expect.objectContaining({ fingerprint: "m1-orig-fp", convert: false }),
    ]);
  });

  it("marks a heic original for conversion when there's no medium", () => {
    const listing = list(master("m1", { medium: false }), asset("a1", "m1"));
    expect(listing.candidates).toEqual([
      expect.objectContaining({ fingerprint: "m1-orig-fp", convert: true }),
    ]);
  });

  it("falls back to the current time when the entry has no date", () => {
    const listing = list(master("m1"), asset("a1", "m1"));
    expect(listing.candidates[0]?.addedAt).toBe(NOW.toISOString());
  });

  it.each([
    {
      why: "no matching image",
      records: [asset("a1", "missing")],
    },
    {
      why: "not added by the album's owner",
      records: [master("m1"), asset("a1", "m1", { owner: "_someone" })],
    },
    {
      why: "not added by the album's owner",
      records: [master("m1", { owner: "_someone" }), asset("a1", "m1")],
    },
    {
      why: "not a photo",
      records: [master("m1", { itemType: "com.apple.quicktime-movie" }), asset("a1", "m1")],
    },
    {
      why: "hidden in photos",
      records: [master("m1"), asset("a1", "m1", { hidden: true })],
    },
    {
      why: "no usable image",
      records: [
        master("m1", { medium: false, originalType: "com.adobe.raw-image" }),
        asset("a1", "m1"),
      ],
    },
  ])("skips a photo with $why", ({ why, records }) => {
    const listing = list(...records);
    expect(listing.candidates).toEqual([]);
    expect(listing.skipped).toEqual([expect.stringContaining(why)]);
    expect(listing.unreadable).toBe(0);
  });

  it("ignores an image with no album entry", () => {
    expect(list(master("m1"))).toEqual({ candidates: [], skipped: [], unreadable: 0 });
  });

  it("ignores error entries and other record types", () => {
    const listing = list(
      {
        reason: "No access allowed on the empty sentinel record ID.",
        serverErrorCode: "INTERNAL_ERROR",
      },
      { recordName: "p1", recordType: "CPLPost" },
      master("m1"),
      asset("a1", "m1"),
    );
    expect(listing.candidates).toHaveLength(1);
    expect(listing.unreadable).toBe(0);
  });

  it("counts records of a known type that don't match their schema", () => {
    const broken = { recordName: "m2", recordType: "CPLMaster", fields: {} };
    const listing = list(master("m1"), asset("a1", "m1"), broken);
    expect(listing.unreadable).toBe(1);
  });
});

describe("chooseSource", () => {
  it("ignores a medium jpeg that's missing part of its data", () => {
    const record = Master.parse(
      master("m1", { mediumFingerprint: false, originalType: "public.jpeg" }),
    );
    expect(chooseSource(record)).toEqual(
      expect.objectContaining({ fingerprint: "m1-orig-fp", convert: false }),
    );
  });
});
