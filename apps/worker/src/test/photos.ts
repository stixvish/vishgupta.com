import { GalleryEntry } from "../photos/schemas.ts";

// parsed through the real schema, so defaults apply exactly as in production
export function galleryEntry(
  overrides: Record<string, unknown> = {},
): GalleryEntry {
  return GalleryEntry.parse({
    file: "website01.jpeg",
    alt: "A lake at dusk",
    width: 3024,
    height: 4032,
    ...overrides,
  });
}
