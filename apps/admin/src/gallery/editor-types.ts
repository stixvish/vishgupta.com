import type { GalleryEdits, SyncedPhoto } from "@vishgupta/shared";

// shared with the page, so nothing here may use workers types
export interface EditorPhoto extends SyncedPhoto {
  // small and resized, for the queue and the crop previews
  thumbnail: string;
  // the stored file itself, for the large view; no transformation
  original: string;
}

export interface EditorGallery {
  photos: EditorPhoto[];
  edits: GalleryEdits;
}
