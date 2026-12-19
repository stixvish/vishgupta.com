import {
  GALLERY_EDITS_KEY,
  GALLERY_SYNCED_KEY,
  GalleryEdits,
  SyncedGallery,
  type SyncedPhoto,
} from "@vishgupta/shared";
import { readBody } from "../body.ts";
import { error, json } from "../respond.ts";
import { readStored } from "../store.ts";
import type { EditorGallery } from "./editor-types.ts";

// one fixed size, so each photo costs at most one transformation a month
const THUMBNAIL_OPTIONS = "width=480,fit=scale-down,format=auto";
// the page sends the whole map; alt text for a few hundred photos fits easily
const MAX_BODY_CHARS = 100_000;

export function toEditorGallery(
  photos: SyncedPhoto[],
  edits: GalleryEdits,
  origin: string,
): EditorGallery {
  return {
    photos: photos.map((photo) => ({
      ...photo,
      thumbnail: new URL(`/cdn-cgi/image/${THUMBNAIL_OPTIONS}/${photo.file}`, origin).href,
      original: new URL(photo.file, origin).href,
    })),
    edits,
  };
}

export async function getGallery(env: Env): Promise<Response> {
  const [synced, edits] = await Promise.all([
    readStored(env.CONTENT, GALLERY_SYNCED_KEY, SyncedGallery),
    readStored(env.CONTENT, GALLERY_EDITS_KEY, GalleryEdits),
  ]);
  // a broken value must not be shown as empty: saving from that view would wipe the edits
  if (synced.status === "broken" || edits.status === "broken") {
    return error(500, "the stored gallery is unreadable; check the logs");
  }
  return json(
    toEditorGallery(
      synced.status === "found" ? synced.value.photos : [],
      edits.status === "found" ? edits.value : {},
      env.IMAGES_ORIGIN,
    ),
  );
}

// replaces every edit at once: nothing reads before writing, so quick saves can't overwrite each other
export async function putEdits(request: Request, env: Env): Promise<Response> {
  const body = await readBody(request, GalleryEdits, MAX_BODY_CHARS);
  if ("refused" in body) {
    return body.refused;
  }
  await env.CONTENT.put(GALLERY_EDITS_KEY, JSON.stringify(body.value));
  return json(body.value);
}
