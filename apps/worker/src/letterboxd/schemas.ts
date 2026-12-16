import { z } from "zod";

const YesNo = z.enum(["Yes", "No"]).transform((value) => value === "Yes");

// values arrive as strings (parseTagValue is off), so numbers are converted here
const Year = z
  .string()
  .regex(/^\d{4}$/)
  .transform(Number);
const Rating = z
  .string()
  .regex(/^\d(\.\d)?$/)
  .transform(Number);

// a diary entry, after lists and other items have been filtered out
export const DiaryItem = z.object({
  link: z.url(),
  "letterboxd:watchedDate": z.iso.date(),
  "letterboxd:filmTitle": z.string(),
  "letterboxd:filmYear": Year.optional(),
  "letterboxd:memberRating": Rating.optional(),
  "letterboxd:memberLike": YesNo.optional(),
  "letterboxd:rewatch": YesNo.optional(),
  description: z.string().optional(),
  guid: z.string(),
});
export type DiaryItem = z.infer<typeof DiaryItem>;

export const Feed = z.object({
  rss: z.object({
    channel: z.object({
      // absent when the feed has no items
      item: z.array(z.record(z.string(), z.unknown())).default([]),
    }),
  }),
});
