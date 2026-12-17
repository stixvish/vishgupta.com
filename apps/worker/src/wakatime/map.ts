import {
  CodingActivity,
  type CodingDay,
  type LanguageShare,
} from "@vishgupta/shared";
import type { z } from "zod";
import type { Stats, Summaries } from "./schemas.ts";

export const MAX_LANGUAGES = 6;
export const MAX_DAYS = 30;

// wakatime's catch-all bucket isn't a language worth showing
const IGNORED_LANGUAGES = new Set(["Other"]);

// what the cron stores; the route adds lastActiveAt live
export const CodingStats = CodingActivity.omit({ lastActiveAt: true });
export type CodingStats = z.infer<typeof CodingStats>;

export function toLanguages(
  languages: Stats["data"]["languages"],
): LanguageShare[] {
  return languages
    .filter(
      (language) =>
        !IGNORED_LANGUAGES.has(language.name) && language.total_seconds > 0,
    )
    .toSorted((a, b) => b.total_seconds - a.total_seconds)
    .slice(0, MAX_LANGUAGES)
    .map((language) => ({
      name: language.name,
      totalSeconds: language.total_seconds,
      percent: language.percent,
    }));
}

export function toDays(summaries: Summaries["data"]): CodingDay[] {
  return summaries
    .map((day) => ({
      date: day.range.date,
      totalSeconds: day.grand_total.total_seconds,
    }))
    .toSorted((a, b) => a.date.localeCompare(b.date))
    .slice(-MAX_DAYS);
}

export function toCodingStats(
  stats: Stats["data"],
  summaries: Summaries["data"],
  syncedAt: Date,
): CodingStats {
  return {
    week: {
      totalSeconds: stats.total_seconds,
      dailyAverageSeconds: stats.daily_average,
      languages: toLanguages(stats.languages),
    },
    days: toDays(summaries),
    syncedAt: syncedAt.toISOString(),
  };
}
