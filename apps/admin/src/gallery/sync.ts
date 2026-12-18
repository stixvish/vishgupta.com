import { GALLERY_SYNCED_KEY, SyncedGallery, type SyncedPhoto } from "@vishgupta/shared";
import { type AlbumSession, downloadUrl, fetchChanges, resolveAlbum } from "../icloud/client.ts";
import { ICloudError } from "../icloud/errors.ts";
import type { LooseRecord } from "../icloud/schemas.ts";
import { type Candidate, toCandidates } from "./album.ts";
import { JpegError, readOrientation, readSize, type Size, stripMetadata } from "./jpeg.ts";

// the free plan allows 50 subrequests per run; each new photo can take three (download, convert, store)
const MAX_NEW_PER_RUN = 10;
const MAX_PAGES = 5;
const EMPTY: SyncedGallery = { syncToken: null, photos: [] };
// longest edge for converted photos; matches apple's medium jpegs
const MAX_EDGE = 2048;

interface Prepared {
  bytes: Uint8Array;
  size: Size;
}

export async function syncAlbum(env: Env): Promise<void> {
  const stored = await readSynced(env);
  const session = await resolveAlbum(env);

  // the usual case: a complete sync, and nothing changed since
  if (stored.syncToken !== null && !(await hasChanges(session, stored.syncToken))) {
    console.log("album: no changes");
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
  const kept = stored.photos.filter((photo) => files.get(photo.id) === photo.file);
  const removed = stored.photos.filter((photo) => files.get(photo.id) !== photo.file);
  const keptIds = new Set(kept.map((photo) => photo.id));
  const waiting = listing.candidates.filter((candidate) => !keptIds.has(candidate.id));

  for (const file of unusedFiles(removed, files.values())) {
    await env.PHOTOS.delete(file);
  }

  const added: SyncedPhoto[] = [];
  let skipped = 0;
  let retry = waiting.length > MAX_NEW_PER_RUN;
  for (const candidate of waiting.slice(0, MAX_NEW_PER_RUN)) {
    const result = await ingest(env, candidate, files.get(candidate.id) ?? "");
    if (result === "retry") {
      retry = true;
    } else if (result === "skip") {
      skipped += 1;
    } else {
      added.push(result);
    }
  }

  const next = SyncedGallery.parse({
    // only a finished sync keeps its token; otherwise the next run lists the whole album again
    syncToken: retry ? null : syncToken,
    photos: [...kept, ...added].toSorted((a, b) => b.addedAt.localeCompare(a.addedAt)),
  });
  await env.CONTENT.put(GALLERY_SYNCED_KEY, JSON.stringify(next));
  // everything not added or given up on is still to do: the next batch and any retries
  const left = waiting.length - added.length - skipped;
  console.log(
    `album: ${added.length} added, ${removed.length} removed, ${skipped} skipped, ${left} left`,
  );
}

// files no album photo uses any more; two entries can share one image, so a shared file stays
export function unusedFiles(removed: SyncedPhoto[], inUse: Iterable<string>): string[] {
  const used = new Set(inUse);
  return [...new Set(removed.map((photo) => photo.file))].filter((file) => !used.has(file));
}

async function readSynced(env: Env): Promise<SyncedGallery> {
  const text = await env.CONTENT.get(GALLERY_SYNCED_KEY);
  if (text === null) {
    return EMPTY;
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    console.warn("album: stored gallery isn't json; starting over");
    return EMPTY;
  }
  const result = SyncedGallery.safeParse(value);
  if (!result.success) {
    console.warn("album: stored gallery is unreadable; starting over");
    return EMPTY;
  }
  return result.data;
}

async function hasChanges(session: AlbumSession, syncToken: string): Promise<boolean> {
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
    console.warn(`album: downloading ${candidate.id} returned ${response.status}`);
    return "retry";
  }
  const bytes = new Uint8Array(await response.arrayBuffer());

  let prepared: Prepared;
  try {
    prepared = await prepare(env, bytes, candidate.convert);
  } catch (err) {
    if (err instanceof JpegError) {
      console.warn(`album: ${candidate.id} isn't a readable jpeg: ${err.message}`);
      return "skip";
    }
    // the images binding failed; that's usually temporary
    console.warn(`album: converting ${candidate.id} failed; will retry`);
    return "retry";
  }

  await env.PHOTOS.put(file, prepared.bytes, {
    httpMetadata: {
      contentType: "image/jpeg",
      cacheControl: "public, max-age=31536000, immutable",
    },
  });
  return {
    id: candidate.id,
    masterId: candidate.masterId,
    file,
    width: prepared.size.width,
    height: prepared.size.height,
    addedAt: candidate.addedAt,
  };
}

// an upright, stripped jpeg: heic and rotated photos go through the images binding first
async function prepare(env: Env, bytes: Uint8Array, convert: boolean): Promise<Prepared> {
  let jpeg = bytes;
  const orientation = convert ? null : readOrientation(bytes);
  if (convert || (orientation !== null && orientation !== 1)) {
    const result = await env.IMAGES.input(new Blob([bytes]).stream())
      .transform({ width: MAX_EDGE, height: MAX_EDGE, fit: "scale-down" })
      .output({ format: "image/jpeg" });
    jpeg = new Uint8Array(await new Response(result.image()).arrayBuffer());
  }
  const clean = stripMetadata(jpeg);
  return { bytes: clean, size: readSize(clean) };
}

// a url-safe name that changes whenever the image does
async function fileName(fingerprint: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(fingerprint));
  const hex = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return `${hex.slice(0, 32)}.jpg`;
}
