import { ICloudError } from "./errors.ts";
import {
  type LooseRecord,
  Resolved,
  ZoneChanges,
  type ZoneId,
} from "./schemas.ts";

const RESOLVE_URL =
  "https://ckdatabasews.icloud.com/database/1/com.apple.photos.cloud/production/public/records/resolve";
const CHANGES_PATH =
  "/database/1/com.apple.photos.cloud/production/shared/changes/zone";
const PAGE_SIZE = 200;

// only what the sync reads; leaving out the rest keeps each response small
const DESIRED_KEYS = [
  "masterRef",
  "isHidden",
  "addedDate",
  "itemType",
  "resJPEGMedRes",
  "resJPEGMedWidth",
  "resJPEGMedHeight",
  "resJPEGMedFingerprint",
  "resOriginalRes",
  "resOriginalWidth",
  "resOriginalHeight",
  "resOriginalFingerprint",
  "resOriginalFileType",
];

export interface AlbumSession {
  token: string;
  accessToken: string;
  partition: string;
  zoneID: ZoneId;
  ownerId: string;
}

export interface ChangesPage {
  records: LooseRecord[];
  syncToken: string;
  moreComing: boolean;
}

// never log urls: they carry the album token
async function post(
  url: string,
  body: unknown,
  label: string,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (cause) {
    throw new ICloudError("unavailable", `${label} failed`, { cause });
  }
  if (
    response.status === 401 ||
    response.status === 403 ||
    response.status === 404
  ) {
    throw new ICloudError(
      "not-public",
      `${label} returned ${response.status}; is the album still public?`,
    );
  }
  if (!response.ok) {
    throw new ICloudError(
      "unavailable",
      `${label} returned ${response.status}`,
    );
  }
  return response.json();
}

export async function resolveAlbum(env: Env): Promise<AlbumSession> {
  const token = env.ICLOUD_ALBUM_TOKEN;
  const url = `${RESOLVE_URL}?${new URLSearchParams({ sharing_url_key: token })}`;
  const result = Resolved.safeParse(
    await post(url, { shortGUIDs: [{ value: token }] }, "resolve"),
  );
  if (!result.success) {
    // most often this means anonymousPublicAccess is missing: the album isn't public any more
    throw new ICloudError("not-public", "resolve returned no public access", {
      cause: result.error,
    });
  }
  const [album] = result.data.results;
  return {
    token,
    accessToken: album.anonymousPublicAccess.token,
    partition: album.anonymousPublicAccess.databasePartition,
    zoneID: album.zoneID,
    ownerId: album.ownerIdentity.userRecordName,
  };
}

export async function fetchChanges(
  session: AlbumSession,
  syncToken: string | null,
): Promise<ChangesPage> {
  const query = new URLSearchParams({
    sharing_url_key: session.token,
    publicAccessAuthToken: session.accessToken,
  });
  const zone = {
    zoneID: session.zoneID,
    resultsLimit: PAGE_SIZE,
    desiredKeys: DESIRED_KEYS,
    ...(syncToken === null ? {} : { syncToken }),
  };
  const url = `${new URL(CHANGES_PATH, session.partition).href}?${query}`;
  const [changes] = ZoneChanges.parse(
    await post(url, { zones: [zone] }, "changes"),
  ).zones;

  if (changes.serverErrorCode !== undefined) {
    throw new ICloudError(
      "rejected",
      `changes refused: ${changes.serverErrorCode}`,
    );
  }
  if (changes.syncToken === undefined) {
    throw new ICloudError("rejected", "changes returned no sync token");
  }
  return {
    records: changes.records,
    syncToken: changes.syncToken,
    moreComing: changes.moreComing,
  };
}

export function downloadUrl(template: string): string {
  // biome-ignore lint/suspicious/noTemplateCurlyInString: apple's placeholder, not a template
  return template.replace("${f}", "photo.jpg");
}
