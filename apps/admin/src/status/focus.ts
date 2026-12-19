import type { Presence, StoredStatus } from "@vishgupta/shared";

// focus names as the phone reports them, lowercased; no focus at all comes through as ""
const PRESENCE_BY_FOCUS: Record<string, Presence> = {
  "": "free",
  personal: "free",
  work: "work",
  "do not disturb": "busy",
  sleep: "away",
  driving: "away",
};

// what the site may show for a focus; anything not listed is away, so a new focus never says "free" by mistake
export function presenceFor(focus: string): { presence: Presence; known: boolean } {
  const presence = PRESENCE_BY_FOCUS[focus.trim().toLowerCase()];
  return presence === undefined ? { presence: "away", known: false } : { presence, known: true };
}

// a report keeps the start time when nothing changed, and always counts as a fresh check-in
export function nextStatus(
  previous: StoredStatus | undefined,
  presence: Presence,
  now: Date,
): StoredStatus {
  const at = now.toISOString();
  return {
    presence,
    since: previous?.presence === presence ? previous.since : at,
    checkedAt: at,
  };
}
