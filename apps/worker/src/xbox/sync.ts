import { getAccountSettings, getTitles } from "./client.ts";
import { toSnapshot, XboxSnapshot } from "./map.ts";

export const XBOX_SNAPSHOT_KEY = "xbox:snapshot";

export async function syncXbox(env: Env): Promise<XboxSnapshot> {
  const syncedAt = new Date();
  const [settings, titles] = await Promise.all([
    getAccountSettings(env),
    getTitles(env),
  ]);
  const data = XboxSnapshot.parse(toSnapshot(settings, titles, syncedAt));
  await env.CACHE.put(XBOX_SNAPSHOT_KEY, JSON.stringify(data));
  return data;
}
