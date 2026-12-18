import { Asset, type LooseRecord, Master } from "../icloud/schemas.ts";

// a photo the album says should be on the site
export interface Candidate {
  id: string;
  masterId: string;
  fingerprint: string;
  downloadTemplate: string;
  addedAt: string;
  convert: boolean;
}

export interface Listing {
  candidates: Candidate[];
  // reasons, for the log
  skipped: string[];
  // records of a known type that didn't match their schema
  unreadable: number;
}

// what each master says it is; anything else (videos included) isn't a photo
const PHOTO_TYPES = new Set(["public.jpeg", "public.heic", "public.heif", "public.png"]);

// originals the images binding can turn into a jpeg
const CONVERTIBLE = new Set(["public.heic", "public.heif", "public.png"]);

export interface Source {
  template: string;
  fingerprint: string;
  // true when the file isn't a jpeg and has to go through the images binding
  convert: boolean;
}

// the medium jpeg if apple made one, otherwise the original, converted when it isn't a jpeg
export function chooseSource(master: Master): Source | null {
  const f = master.fields;
  if (f.resJPEGMedRes && f.resJPEGMedFingerprint) {
    return {
      template: f.resJPEGMedRes.value.downloadURL,
      fingerprint: f.resJPEGMedFingerprint.value,
      convert: false,
    };
  }
  const type = f.resOriginalFileType?.value;
  if (f.resOriginalRes && f.resOriginalFingerprint && type !== undefined) {
    if (type === "public.jpeg" || CONVERTIBLE.has(type)) {
      return {
        template: f.resOriginalRes.value.downloadURL,
        fingerprint: f.resOriginalFingerprint.value,
        convert: type !== "public.jpeg",
      };
    }
  }
  return null;
}

function toAddedAt(asset: Asset, now: Date): string {
  const added = asset.fields.addedDate?.value;
  const date = added === undefined ? now : new Date(added);
  return Number.isNaN(date.getTime()) ? now.toISOString() : date.toISOString();
}

export function toCandidates(records: LooseRecord[], ownerId: string, now: Date): Listing {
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
    if (asset.created.userRecordName !== ownerId || master.created.userRecordName !== ownerId) {
      skipped.push(`${asset.recordName}: not added by the album's owner`);
      continue;
    }
    if (!PHOTO_TYPES.has(master.fields.itemType.value)) {
      skipped.push(`${asset.recordName}: not a photo (${master.fields.itemType.value})`);
      continue;
    }
    if (asset.fields.isHidden?.value === 1) {
      skipped.push(`${asset.recordName}: hidden in photos`);
      continue;
    }
    const source = chooseSource(master);
    if (source === null) {
      skipped.push(`${asset.recordName}: no usable image (${master.fields.itemType.value})`);
      continue;
    }
    candidates.push({
      id: asset.recordName,
      masterId,
      fingerprint: source.fingerprint,
      downloadTemplate: source.template,
      convert: source.convert,
      addedAt: toAddedAt(asset, now),
    });
  }
  return { candidates, skipped, unreadable };
}
