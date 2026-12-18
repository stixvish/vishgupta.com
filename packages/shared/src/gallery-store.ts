import { z } from "zod";
import { Photo } from "./photos.ts";

export const GALLERY_SYNCED_KEY = "gallery:synced";
export const GALLERY_EDITS_KEY = "gallery:edits";

// written only by the admin's album sync
export const SyncedPhoto = z.object({
  // the album asset's record name: the photo's id everywhere else
  id: z.string().min(1),
  // the master record; a deletion can name either one
  masterId: z.string().min(1),
  // the r2 key, a hash of apple's fingerprint for this image
  file: z.string().regex(/^[a-f0-9]{32}\.jpg$/),
  width: z.int().positive(),
  height: z.int().positive(),
  addedAt: z.iso.datetime(),
});
export type SyncedPhoto = z.infer<typeof SyncedPhoto>;

export const SyncedGallery = z.object({
  // null before the first sync; afterwards, where the next one picks up
  syncToken: z.string().nullable(),
  photos: z.array(SyncedPhoto),
});
export type SyncedGallery = z.infer<typeof SyncedGallery>;

// written only by the editor; anything unset falls back to a default
export const PhotoEdit = z.object({
  alt: z.string().min(1).optional(),
  focus: Photo.shape.focus.optional(),
  hidden: z.boolean().optional(),
});
export type PhotoEdit = z.infer<typeof PhotoEdit>;

export const GalleryEdits = z.record(z.string(), PhotoEdit);
export type GalleryEdits = z.infer<typeof GalleryEdits>;
