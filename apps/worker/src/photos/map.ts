import type { Photo } from "@vishgupta/shared";
import type { GalleryEntry } from "./schemas.ts";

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
