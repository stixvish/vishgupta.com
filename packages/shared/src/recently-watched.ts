import { z } from "zod";

export const Review = z.object({
  text: z.string(),
  spoilers: z.boolean(),
});
export type Review = z.infer<typeof Review>;

export const DiaryEntry = z.object({
  film: z.object({
    title: z.string(),
    year: z.int().nullable(),
    posterUrl: z.url().nullable(),
  }),
  // your diary or review page for the film
  url: z.url(),
  watchedOn: z.iso.date(),
  // half-star ratings from 0.5 to 5; null when unrated
  rating: z.number().min(0.5).max(5).multipleOf(0.5).nullable(),
  liked: z.boolean(),
  rewatch: z.boolean(),
  review: Review.nullable(),
});
export type DiaryEntry = z.infer<typeof DiaryEntry>;

export const RecentlyWatched = z.object({
  entries: z.array(DiaryEntry).max(5),
  syncedAt: z.iso.datetime(),
});
export type RecentlyWatched = z.infer<typeof RecentlyWatched>;
