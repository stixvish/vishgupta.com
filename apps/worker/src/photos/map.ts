import type { Photo, PhotoSource } from "@vishgupta/shared";
import type { GalleryEntry } from "./schemas.ts";

// srcset widths; the largest is also capped by the original's width
export const SOURCE_WIDTHS = [640, 960, 1280, 1920, 2560] as const;
const MAX_WIDTH = Math.max(...SOURCE_WIDTHS);

export function toSources(origin: string, entry: GalleryEntry): PhotoSource[] {
  const smaller = SOURCE_WIDTHS.filter((width) => width < entry.width);
  const largest = Math.min(entry.width, MAX_WIDTH);
  return [...new Set([...smaller, largest])].map((width) => ({
    url: new URL(
      `/cdn-cgi/image/width=${width},format=auto/${entry.file}`,
      origin,
    ).href,
    width,
  }));
}

export function toPhotos(entries: GalleryEntry[], origin: string): Photo[] {
  return entries
    .filter((entry) => !entry.hidden)
    .map((entry) => ({
      id: entry.file.replace(/\.[^.]+$/, ""),
      alt: entry.alt,
      width: entry.width,
      height: entry.height,
      focus: entry.focus,
      sources: toSources(origin, entry),
    }));
}
