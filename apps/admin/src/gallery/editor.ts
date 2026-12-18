import {
  GALLERY_EDITS_KEY,
  GALLERY_SYNCED_KEY,
  GalleryEdits,
  SyncedGallery,
  type SyncedPhoto,
} from "@vishgupta/shared";
import { error, json } from "../respond.ts";
import { readStored } from "../store.ts";

// one fixed size, so each photo costs at most one transformation a month
const THUMBNAIL_OPTIONS = "width=480,fit=scale-down,format=auto";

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
