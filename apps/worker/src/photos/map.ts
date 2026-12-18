import type { GalleryEdits, Photo, SyncedPhoto } from "@vishgupta/shared";
import type { GalleryEntry } from "./schemas.ts";

const CENTER = { x: 50, y: 50 };

export function toPhotos(entries: GalleryEntry[], origin: string): Photo[] {
  return entries
    .filter((entry) => !entry.hidden)
    .map((entry) => ({
      id: entry.file.replace(/\.[^.]+$/, ""),
      alt: entry.alt,
      url: new URL(entry.file, origin).href,
      width: entry.width,
      height: entry.height,
      focus: entry.focus,
    }));
}

// photos with alt text that aren't hidden, newest first; the public id is the file's hash, never apple's id
export function listPhotos(synced: SyncedPhoto[], edits: GalleryEdits, origin: string): Photo[] {
  return synced.flatMap((photo) => {
    const edit = edits[photo.id];
    if (edit?.alt === undefined || edit.hidden === true) {
      return [];
    }
    return [
      {
        id: photo.file.replace(/\.jpg$/, ""),
        alt: edit.alt,
        url: new URL(photo.file, origin).href,
        width: photo.width,
        height: photo.height,
        focus: edit.focus ?? CENTER,
      },
    ];
  });
}
