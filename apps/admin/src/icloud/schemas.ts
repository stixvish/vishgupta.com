import { z } from "zod";

// cloudkit wraps every field as { value, type }
function field<T extends z.ZodType>(value: T) {
  return z.object({ value });
}

// sent back to apple exactly as received, unknown keys included
export const ZoneId = z.looseObject({
  zoneName: z.string(),
  ownerRecordName: z.string(),
});
export type ZoneId = z.infer<typeof ZoneId>;

export const Resolved = z.object({
  results: z.tuple(
    [
      z.object({
        zoneID: ZoneId,
        ownerIdentity: z.object({ userRecordName: z.string() }),
        // missing when the album isn't public
        anonymousPublicAccess: z.object({
          token: z.string(),
          databasePartition: z.url(),
        }),
      }),
    ],
    z.unknown(),
  ),
});

// first pass: enough to sort records; deletion markers have no type and no fields
export const LooseRecord = z.looseObject({
  recordName: z.string(),
  recordType: z.string().optional(),
  deleted: z.boolean().optional(),
});
export type LooseRecord = z.infer<typeof LooseRecord>;

export const ZoneChanges = z.object({
  zones: z.tuple(
    [
      z.object({
        records: z.array(LooseRecord).default([]),
        syncToken: z.string().optional(),
        moreComing: z.boolean().default(false),
        serverErrorCode: z.string().optional(),
      }),
    ],
    z.unknown(),
  ),
});

const Creator = z.object({ userRecordName: z.string() });

const Rendition = z.object({ downloadURL: z.string() });

// second pass: the image record
export const Master = z.object({
  recordName: z.string(),
  created: Creator,
  fields: z.object({
    resJPEGMedRes: field(Rendition),
    resJPEGMedWidth: field(z.int().positive()),
    resJPEGMedHeight: field(z.int().positive()),
    resJPEGMedFingerprint: field(z.string().min(1)),
    // only videos have these; a live photo's motion is a separate field the sync ignores
    resVidMedRes: field(z.unknown()).optional(),
    resVidSmallRes: field(z.unknown()).optional(),
  }),
});
export type Master = z.infer<typeof Master>;

// second pass: the album entry pointing at an image
export const Asset = z.object({
  recordName: z.string(),
  created: Creator,
  fields: z.object({
    masterRef: field(z.object({ recordName: z.string() })),
    isHidden: field(z.number()).optional(),
    addedDate: field(z.number()).optional(),
  }),
});
export type Asset = z.infer<typeof Asset>;
