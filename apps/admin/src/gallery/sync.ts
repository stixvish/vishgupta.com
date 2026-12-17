import {
  GALLERY_SYNCED_KEY,
  SyncedGallery,
  type SyncedPhoto,
} from "@vishgupta/shared";
import {
  type AlbumSession,
  downloadUrl,
  fetchChanges,
  resolveAlbum,
} from "../icloud/client.ts";
import { ICloudError } from "../icloud/errors.ts";
import type { LooseRecord } from "../icloud/schemas.ts";
import { type Candidate, toCandidates } from "./album.ts";
import { JpegError, readOrientation, stripMetadata } from "./jpeg.ts";

// the free plan allows 50 fetches per run; this leaves room for the album calls
const MAX_NEW_PER_RUN = 10;
const MAX_PAGES = 5;
const EMPTY: SyncedGallery = { syncToken: null, photos: [] };

export async function syncAlbum(env: Env): Promise<void> {
  const stored = await readSynced(env);
  const session = await resolveAlbum(env);

  // the usual case: a complete sync, and nothing changed since
  if (
    stored.syncToken !== null &&
    !(await hasChanges(session, stored.syncToken))
  ) {
    return;
  }

  const { records, syncToken } = await listAll(session);
  const listing = toCandidates(records, session.ownerId, new Date());
  for (const reason of listing.skipped) {
    console.warn(`album: skipped ${reason}`);
  }
  // a listing we can't fully read must never delete photos
  if (listing.unreadable > 0) {
    throw new Error(
      `album: ${listing.unreadable} records didn't match the expected format; nothing changed`,
    );
  }

  const files = new Map<string, string>();
  for (const candidate of listing.candidates) {
    files.set(candidate.id, await fileName(candidate.fingerprint));
  }

  // a photo stays if it's still in the album with the same image; anything else is replaced or removed
  const kept = stored.photos.filter(
    (photo) => files.get(photo.id) === photo.file,
  );
  const removed = stored.photos.filter(
    (photo) => files.get(photo.id) !== photo.file,
  );
  const keptIds = new Set(kept.map((photo) => photo.id));
  const waiting = listing.candidates.filter(
    (candidate) => !keptIds.has(candidate.id),
  );

  for (const photo of removed) {
    await env.PHOTOS.delete(photo.file);
  }

  const added: SyncedPhoto[] = [];
  let retry = waiting.length > MAX_NEW_PER_RUN;
  for (const candidate of waiting.slice(0, MAX_NEW_PER_RUN)) {
    const result = await ingest(env, candidate, files.get(candidate.id) ?? "");
    if (result === "retry") {
      retry = true;
    } else if (result !== "skip") {
      added.push(result);
    }
  }

  const next = SyncedGallery.parse({
    // only a finished sync keeps its token; otherwise the next run lists the whole album again
    syncToken: retry ? null : syncToken,
    photos: [...kept, ...added].toSorted((a, b) =>
      b.addedAt.localeCompare(a.addedAt),
    ),
  });
  await env.CONTENT.put(GALLERY_SYNCED_KEY, JSON.stringify(next));
  console.log(
    `album: ${added.length} added, ${removed.length} removed, ${Math.max(0, waiting.length - MAX_NEW_PER_RUN)} waiting`,
  );
}

async function readSynced(env: Env): Promise<SyncedGallery> {
  const value = await env.CONTENT.get(GALLERY_SYNCED_KEY, "json");
  if (value === null) {
    return EMPTY;
  }
  const result = SyncedGallery.safeParse(value);
  if (!result.success) {
    console.warn("album: stored gallery is unreadable; starting over");
    return EMPTY;
  }
  return result.data;
}

async function hasChanges(
  session: AlbumSession,
  syncToken: string,
): Promise<boolean> {
  try {
    const page = await fetchChanges(session, syncToken);
    return page.records.length > 0 || page.moreComing;
  } catch (err) {
    // an expired token isn't a failure: list everything instead
    if (err instanceof ICloudError && err.kind === "rejected") {
      return true;
    }
    throw err;
  }
}

async function listAll(
  session: AlbumSession,
): Promise<{ records: LooseRecord[]; syncToken: string }> {
  const records: LooseRecord[] = [];
  let token: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await fetchChanges(session, token);
    records.push(...result.records);
    token = result.syncToken;
    if (!result.moreComing) {
      return { records, syncToken: token };
    }
  }
  throw new Error(`album: more than ${MAX_PAGES} pages; raise MAX_PAGES`);
}

// "retry": try again next run (a temporary problem); "skip": this image can't be used as it is
async function ingest(
  env: Env,
  candidate: Candidate,
  file: string,
): Promise<SyncedPhoto | "retry" | "skip"> {
  const response = await fetch(downloadUrl(candidate.downloadTemplate));
  if (!response.ok) {
    console.warn(
      `album: downloading ${candidate.id} returned ${response.status}`,
    );
    return "retry";
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  try {
    const orientation = readOrientation(bytes);
    if (orientation !== null && orientation !== 1) {
      console.warn(
        `album: ${candidate.id} isn't upright (orientation ${orientation}); skipped`,
      );
      return "skip";
    }
    await env.PHOTOS.put(file, stripMetadata(bytes), {
      httpMetadata: {
        contentType: "image/jpeg",
        cacheControl: "public, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    if (err instanceof JpegError) {
      console.warn(
        `album: ${candidate.id} isn't a readable jpeg: ${err.message}`,
      );
      return "skip";
    }
    throw err;
  }
  return {
    id: candidate.id,
    masterId: candidate.masterId,
    file,
    width: candidate.width,
    height: candidate.height,
    addedAt: candidate.addedAt,
  };
}

// a url-safe name that changes whenever the image does
async function fileName(fingerprint: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(fingerprint),
  );
  const hex = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return `${hex.slice(0, 32)}.jpg`;
}
