import { z } from "zod";

export const Photo = z.object({
  id: z.string(),
  alt: z.string().min(1),
  // the original, full size; the page builds resized urls from it
  url: z.url(),
  // the original's size, so the page never asks for a bigger version
  width: z.int().positive(),
  height: z.int().positive(),
  // the point to keep in view when cropping, in percent from the top left
  focus: z.object({
    x: z.number().min(0).max(100),
    y: z.number().min(0).max(100),
  }),
});
export type Photo = z.infer<typeof Photo>;

export const Photos = z.object({
  photos: z.array(Photo),
});
export type Photos = z.infer<typeof Photos>;
