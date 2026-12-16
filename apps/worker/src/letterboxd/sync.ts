import { RecentlyWatched } from "@vishgupta/shared";
import { fetchFeed, parseDiary } from "./feed.ts";
import { toRecentlyWatched } from "./map.ts";

export const RECENTLY_WATCHED_KEY = "letterboxd:recently-watched";

// writes only after everything succeeds, so a failed sync leaves the last good copy in place
export async function syncLetterboxd(env: Env): Promise<RecentlyWatched> {
  const syncedAt = new Date();
  const data = RecentlyWatched.parse(
    toRecentlyWatched(parseDiary(await fetchFeed(env)), syncedAt),
  );
  await env.CACHE.put(RECENTLY_WATCHED_KEY, JSON.stringify(data));
  return data;
}
