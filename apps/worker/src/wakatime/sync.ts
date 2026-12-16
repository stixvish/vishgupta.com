import { getDailyTotals, getWeekStats } from "./client.ts";
import { CodingStats, toCodingStats } from "./map.ts";

export const CODING_STATS_KEY = "wakatime:coding-stats";

// both calls must succeed and validate before anything is written
export async function syncWakaTime(env: Env): Promise<CodingStats> {
  const syncedAt = new Date();
  const [stats, summaries] = await Promise.all([
    getWeekStats(env),
    getDailyTotals(env),
  ]);
  const data = CodingStats.parse(toCodingStats(stats, summaries, syncedAt));
  await env.CACHE.put(CODING_STATS_KEY, JSON.stringify(data));
  return data;
}
