import type { GalleryEdits, SyncedPhoto } from "@vishgupta/shared";

// shared with the page, so nothing here may use workers types
export interface EditorPhoto extends SyncedPhoto {
  thumbnail: string;
}

export interface EditorGallery {
  photos: EditorPhoto[];
  edits: GalleryEdits;
}
