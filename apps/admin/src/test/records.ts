// icloud records as the album listing returns them, for tests

export const OWNER = "_owner";

function rendition(name: string) {
  return { value: { downloadURL: `https://example.com/${name}` } };
}

export interface MasterOptions {
  itemType?: string;
  medium?: boolean;
  mediumFingerprint?: boolean;
  originalType?: string;
  owner?: string;
}

// an image record; by default a heic photo with a medium jpeg, like most iphone photos
export function master(id: string, options: MasterOptions = {}) {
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

export interface AssetOptions {
  owner?: string;
  hidden?: boolean;
  addedDate?: number;
}

// an album entry pointing at an image record
export function asset(id: string, masterId: string, options: AssetOptions = {}) {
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
