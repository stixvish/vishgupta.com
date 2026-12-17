import { Asset, type LooseRecord, Master } from "../icloud/schemas.ts";

// a photo the album says should be on the site
export interface Candidate {
  id: string;
  masterId: string;
  fingerprint: string;
  width: number;
  height: number;
  downloadTemplate: string;
  addedAt: string;
}

export interface Listing {
  candidates: Candidate[];
  // reasons, for the log
  skipped: string[];
  // records of a known type that didn't match their schema
  unreadable: number;
}

// what each master says it is; anything else (videos included) isn't a photo
const PHOTO_TYPES = new Set([
  "public.jpeg",
  "public.heic",
  "public.heif",
  "public.png",
]);

interface Jpeg {
  template: string;
  width: number;
  height: number;
  fingerprint: string;
}

// the medium jpeg if apple made one, otherwise the original when it's already a jpeg
export function chooseJpeg(master: Master): Jpeg | null {
  const f = master.fields;
  if (
    f.resJPEGMedRes &&
    f.resJPEGMedWidth &&
    f.resJPEGMedHeight &&
    f.resJPEGMedFingerprint
  ) {
    return {
      template: f.resJPEGMedRes.value.downloadURL,
      width: f.resJPEGMedWidth.value,
      height: f.resJPEGMedHeight.value,
      fingerprint: f.resJPEGMedFingerprint.value,
    };
  }
  if (
    f.resOriginalFileType?.value === "public.jpeg" &&
    f.resOriginalRes &&
    f.resOriginalWidth &&
    f.resOriginalHeight &&
    f.resOriginalFingerprint
  ) {
    return {
      template: f.resOriginalRes.value.downloadURL,
      width: f.resOriginalWidth.value,
      height: f.resOriginalHeight.value,
      fingerprint: f.resOriginalFingerprint.value,
    };
  }
  return null;
}

function toAddedAt(asset: Asset, now: Date): string {
  const added = asset.fields.addedDate?.value;
  const date = added === undefined ? now : new Date(added);
  return Number.isNaN(date.getTime()) ? now.toISOString() : date.toISOString();
}

export function toCandidates(
  records: LooseRecord[],
  ownerId: string,
  now: Date,
): Listing {
  // first pass: sort the records into masters and assets
  const masters = new Map<string, Master>();
  const assets: Asset[] = [];
  let unreadable = 0;

  for (const record of records) {
    if (record.recordType === "CPLMaster") {
      const master = Master.safeParse(record);
      if (master.success) {
        masters.set(master.data.recordName, master.data);
      } else {
        unreadable += 1;
      }
    } else if (record.recordType === "CPLAsset") {
      const asset = Asset.safeParse(record);
      if (asset.success) {
        assets.push(asset.data);
      } else {
        unreadable += 1;
      }
    }
  }

  // second pass: pair each asset with its master and decide
  const candidates: Candidate[] = [];
  const skipped: string[] = [];
  for (const asset of assets) {
    const masterId = asset.fields.masterRef.value.recordName;
    const master = masters.get(masterId);
    if (master === undefined) {
      skipped.push(`${asset.recordName}: no matching image`);
      continue;
    }
    if (
      asset.created.userRecordName !== ownerId ||
      master.created.userRecordName !== ownerId
    ) {
      skipped.push(`${asset.recordName}: not added by the album's owner`);
      continue;
    }
    if (!PHOTO_TYPES.has(master.fields.itemType.value)) {
      skipped.push(
        `${asset.recordName}: not a photo (${master.fields.itemType.value})`,
      );
      continue;
    }
    if (asset.fields.isHidden?.value === 1) {
      skipped.push(`${asset.recordName}: hidden in photos`);
      continue;
    }
    const jpeg = chooseJpeg(master);
    if (jpeg === null) {
      skipped.push(
        `${asset.recordName}: no jpeg version; export it as a jpeg and re-add it`,
      );
      continue;
    }
    candidates.push({
      id: asset.recordName,
      masterId,
      fingerprint: jpeg.fingerprint,
      width: jpeg.width,
      height: jpeg.height,
      downloadTemplate: jpeg.template,
      addedAt: toAddedAt(asset, now),
    });
  }
  return { candidates, skipped, unreadable };
}
