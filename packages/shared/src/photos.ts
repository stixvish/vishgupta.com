import { z } from "zod";

export const PhotoSource = z.object({
  url: z.url(),
  width: z.int().positive(),
});
export type PhotoSource = z.infer<typeof PhotoSource>;

export const Photo = z.object({
  id: z.string(),
  alt: z.string().min(1),
  // the original's size, for the aspect ratio
  width: z.int().positive(),
  height: z.int().positive(),
  // the point to keep in view when cropping, in percent from the top left
  focus: z.object({
    x: z.number().min(0).max(100),
    y: z.number().min(0).max(100),
  }),
  // resized versions, smallest first; the browser picks one
  sources: z.array(PhotoSource).min(1),
});
export type Photo = z.infer<typeof Photo>;

export const Photos = z.object({
  photos: z.array(Photo),
});
export type Photos = z.infer<typeof Photos>;
