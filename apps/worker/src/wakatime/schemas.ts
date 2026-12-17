import { z } from "zod";

const Language = z.object({
  name: z.string(),
  total_seconds: z.number(),
  percent: z.number(),
});

export const Stats = z.object({
  data: z.object({
    total_seconds: z.number(),
    daily_average: z.number(),
    is_up_to_date: z.boolean(),
    languages: z.array(Language),
  }),
});
export type Stats = z.infer<typeof Stats>;

export const Summaries = z.object({
  data: z.array(
    z.object({
      grand_total: z.object({ total_seconds: z.number() }),
      range: z.object({ date: z.iso.date() }),
    }),
  ),
});
export type Summaries = z.infer<typeof Summaries>;

export const CurrentUser = z.object({
  data: z.object({
    // null for an account that has never sent a heartbeat
    last_heartbeat_at: z.iso.datetime().nullable(),
  }),
});
