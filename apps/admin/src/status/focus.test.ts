import { describe, expect, it } from "vitest";
import { nextStatus, presenceFor } from "./focus.ts";

describe("presenceFor", () => {
  it.each([
    { focus: "", presence: "free" },
    { focus: "Personal", presence: "free" },
    { focus: "Work", presence: "work" },
    { focus: "Do Not Disturb", presence: "busy" },
    { focus: "Sleep", presence: "away" },
    { focus: "Driving", presence: "away" },
    { focus: "  work  ", presence: "work" },
  ])("maps $focus to $presence", ({ focus, presence }) => {
    expect(presenceFor(focus)).toEqual({ presence, known: true });
  });

  it("treats a focus it doesn't know as away", () => {
    expect(presenceFor("Gaming")).toEqual({ presence: "away", known: false });
  });
});

describe("nextStatus", () => {
  const earlier = new Date("2026-12-19T09:00:00.000Z");
  const now = new Date("2026-12-19T11:00:00.000Z");
  const working = {
    presence: "work",
    since: earlier.toISOString(),
    checkedAt: earlier.toISOString(),
  } as const;

  it("starts the clock on the first report", () => {
    expect(nextStatus(undefined, "free", now)).toEqual({
      presence: "free",
      since: now.toISOString(),
      checkedAt: now.toISOString(),
    });
  });

  it("keeps the start time when a heartbeat reports the same presence", () => {
    expect(nextStatus(working, "work", now)).toEqual({
      presence: "work",
      since: earlier.toISOString(),
      checkedAt: now.toISOString(),
    });
  });

  it("restarts the clock when the presence changes", () => {
    expect(nextStatus(working, "away", now).since).toBe(now.toISOString());
  });
});
