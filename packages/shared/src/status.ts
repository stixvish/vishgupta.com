import { z } from "zod";

export const STATUS_KEY = "status:current";

// what the site may say about me; the phone's focus names never leave the admin worker
export const Presence = z.enum(["free", "work", "busy", "away"]);
export type Presence = z.infer<typeof Presence>;

// written only by the admin, whenever the phone reports in
export const StoredStatus = z.object({
  presence: Presence,
  // when the presence last changed
  since: z.iso.datetime(),
  // when the phone last reported, changed or not; a quiet phone makes the status stale
  checkedAt: z.iso.datetime(),
});
export type StoredStatus = z.infer<typeof StoredStatus>;

// what /api/status serves
export const Status = z.object({
  // null when the phone hasn't reported in a while
  presence: Presence.nullable(),
  // only while working, so the site can say "for 2 hours"; never for away or busy
  since: z.iso.datetime().nullable(),
});
export type Status = z.infer<typeof Status>;
