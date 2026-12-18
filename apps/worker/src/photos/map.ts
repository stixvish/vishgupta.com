import type { GalleryEdits, Photo, SyncedPhoto } from "@vishgupta/shared";

const CENTER = { x: 50, y: 50 };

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
