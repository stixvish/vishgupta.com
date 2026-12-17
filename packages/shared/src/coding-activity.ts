import { z } from "zod";

export const LanguageShare = z.object({
  name: z.string(),
  totalSeconds: z.number().nonnegative(),
  percent: z.number().min(0).max(100),
});
export type LanguageShare = z.infer<typeof LanguageShare>;

// one square of the contribution map; dates are calendar days in my timezone
export const CodingDay = z.object({
  date: z.iso.date(),
  totalSeconds: z.number().nonnegative(),
});
export type CodingDay = z.infer<typeof CodingDay>;

export const CodingActivity = z.object({
  week: z.object({
    totalSeconds: z.number().nonnegative(),
    // wakatime's average, which skips days without coding
    dailyAverageSeconds: z.number().nonnegative(),
    languages: z.array(LanguageShare).max(6),
  }),
  // oldest first
  days: z.array(CodingDay).max(30),
  // null when the live check fails; the rest of the data is still valid
  lastActiveAt: z.iso.datetime().nullable(),
  syncedAt: z.iso.datetime(),
});
export type CodingActivity = z.infer<typeof CodingActivity>;
