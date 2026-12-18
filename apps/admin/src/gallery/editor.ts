import {
  GALLERY_EDITS_KEY,
  GALLERY_SYNCED_KEY,
  GalleryEdits,
  SyncedGallery,
  type SyncedPhoto,
} from "@vishgupta/shared";
import { z } from "zod";
import { error, json } from "../respond.ts";
import { readStored } from "../store.ts";

// one fixed size, so each photo costs at most one transformation a month
const THUMBNAIL_OPTIONS = "width=480,fit=scale-down,format=auto";
// the page sends the whole map; alt text for a few hundred photos fits easily
const MAX_BODY_CHARS = 100_000;

export interface EditorPhoto extends SyncedPhoto {
  thumbnail: string;
}

export interface EditorGallery {
  photos: EditorPhoto[];
  edits: GalleryEdits;
}

export function toEditorGallery(
  photos: SyncedPhoto[],
  edits: GalleryEdits,
  origin: string,
): EditorGallery {
  return {
    photos: photos.map((photo) => ({
      ...photo,
      thumbnail: new URL(`/cdn-cgi/image/${THUMBNAIL_OPTIONS}/${photo.file}`, origin).href,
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
  const type = request.headers.get("Content-Type")?.split(";")[0]?.trim();
  if (type !== "application/json") {
    return error(415, "send the edits as json");
  }
  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) {
    return error(413, "the edits are too large");
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return error(400, "the body isn't valid json");
  }
  const result = GalleryEdits.safeParse(value);
  if (!result.success) {
    return error(400, z.prettifyError(result.error));
  }
  await env.CONTENT.put(GALLERY_EDITS_KEY, JSON.stringify(result.data));
  return json(result.data);
}
