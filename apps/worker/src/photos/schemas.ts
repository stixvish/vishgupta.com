import { z } from "zod";

// one photo as written in the gallery kv value
export const GalleryEntry = z.object({
  file: z.string().regex(/^[a-z0-9-]+\.(jpe?g|png|webp)$/),
  alt: z.string().min(1),
  width: z.int().positive(),
  height: z.int().positive(),
  focus: z
    .object({
      x: z.number().min(0).max(100),
      y: z.number().min(0).max(100),
    })
    .default({ x: 50, y: 50 }),
  hidden: z.boolean().default(false),
});
export type GalleryEntry = z.infer<typeof GalleryEntry>;

export const Gallery = z
  .array(GalleryEntry)
  .refine(
    (entries) =>
      new Set(entries.map((entry) => entry.file)).size === entries.length,
    {
      message: "each file may appear only once",
    },
  );
export type Gallery = z.infer<typeof Gallery>;
