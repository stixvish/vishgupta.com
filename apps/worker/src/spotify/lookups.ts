import { z } from "zod";
import { getArtistImages, getPlaylistName } from "./client.ts";
import * as spotify from "./schemas.ts";

// playlist names and artist images rarely change
const LOOKUP_TTL_SECONDS = 7 * 24 * 60 * 60;

// what we store in kv; validated on read in case an older deploy stored a different shape
const CachedPlaylist = z.object({ name: z.string().nullable() });
const CachedImages = z.array(spotify.Image);

const playlistKey = (id: string) => `spotify:playlist:${id}`;
const artistKey = (id: string) => `spotify:artist:${id}`;

export async function getCachedPlaylistName(
  env: Env,
  id: string,
): Promise<string | null> {
  const cached = CachedPlaylist.safeParse(
    await env.CACHE.get(playlistKey(id), "json"),
  );
  if (cached.success) {
    return cached.data.name;
  }

  const name = await getPlaylistName(env, id);

  // stored even when null, so unreadable playlists aren't looked up again all week
  await env.CACHE.put(playlistKey(id), JSON.stringify({ name }), {
    expirationTtl: LOOKUP_TTL_SECONDS,
  });

  return name;
}

export async function getCachedArtistImages(
  env: Env,
  ids: readonly string[],
): Promise<Map<string, spotify.Image[]>> {
  const images = new Map<string, spotify.Image[]>();
  const missing: string[] = [];

  const cached = await Promise.all(
    ids.map(
      async (id) => [id, await env.CACHE.get(artistKey(id), "json")] as const,
    ),
  );

  for (const [id, value] of cached) {
    const parsed = CachedImages.safeParse(value);
    if (parsed.success) {
      images.set(id, parsed.data);
    } else {
      missing.push(id);
    }
  }

  if (missing.length > 0) {
    const fetched = await getArtistImages(env, missing);

    await Promise.all(
      missing.map((id) => {
        // artists spotify couldn't find are cached as having no images
        const artistImages = fetched.get(id) ?? [];
        images.set(id, artistImages);
        return env.CACHE.put(artistKey(id), JSON.stringify(artistImages), {
          expirationTtl: LOOKUP_TTL_SECONDS,
        });
      }),
    );
  }

  return images;
}
