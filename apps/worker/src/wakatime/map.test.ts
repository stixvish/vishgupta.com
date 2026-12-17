import { describe, expect, it } from "vitest";
import { lastDays, statsBody, summariesBody } from "../test/wakatime.ts";
import {
  MAX_DAYS,
  MAX_LANGUAGES,
  toCodingStats,
  toDays,
  toLanguages,
} from "./map.ts";

function language(name: string, totalSeconds: number) {
  return { name, total_seconds: totalSeconds, percent: totalSeconds / 100 };
}

describe("toLanguages", () => {
  it("drops other and unused languages", () => {
    const languages = [
      language("Other", 900),
      language("Rust", 0),
      language("TypeScript", 600),
    ];
    expect(toLanguages(languages).map((l) => l.name)).toEqual(["TypeScript"]);
  });

  it("keeps the most used languages, most used first", () => {
    const languages = Array.from({ length: MAX_LANGUAGES + 2 }, (_, i) =>
      language(`Language ${i}`, (i + 1) * 100),
    );
    const names = toLanguages(languages).map((l) => l.name);
    expect(names).toHaveLength(MAX_LANGUAGES);
    expect(names[0]).toBe(`Language ${MAX_LANGUAGES + 1}`);
  });

  it("renames fields for the contract", () => {
    expect(toLanguages([language("Python", 3_600)])).toEqual([
      { name: "Python", totalSeconds: 3_600, percent: 36 },
    ]);
  });
});

describe("toDays", () => {
  it("orders days oldest first", () => {
    const days = toDays(summariesBody(lastDays(3).toReversed()).data);
    expect(days.map((d) => d.date)).toEqual(lastDays(3));
  });

  it("keeps only the newest days", () => {
    const days = toDays(summariesBody(lastDays(MAX_DAYS + 1)).data);
    expect(days).toHaveLength(MAX_DAYS);
    expect(days.at(-1)?.date).toBe("2026-12-16");
  });
});

describe("toCodingStats", () => {
  it("maps the week and records when it synced", () => {
    const stats = toCodingStats(
      statsBody().data,
      summariesBody(lastDays(2)).data,
      new Date("2026-12-16T12:00:00.000Z"),
    );
    expect(stats.week).toMatchObject({
      totalSeconds: 61_939.966,
      dailyAverageSeconds: 10_323,
    });
    expect(stats.syncedAt).toBe("2026-12-16T12:00:00.000Z");
  });
});
