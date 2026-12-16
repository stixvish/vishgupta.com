import { forgetAccessToken, getAccessToken } from "./auth.ts";
import { SpotifyError } from "./errors.ts";
import * as spotify from "./schemas.ts";

const API_URL = "https://api.spotify.com/v1";

// spotify's limit for one several-artists request
const MAX_ARTIST_IDS = 50;

async function get(env: Env, path: string): Promise<Response> {
  const token = await getAccessToken(env);

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new SpotifyError("unavailable", `request to ${path} failed`);
  }

  if (response.status === 401) {
    await forgetAccessToken(env);
    throw new SpotifyError("auth", `${path} rejected the access token`);
  }

  if (response.status === 429) {
    const retryAfter = Number.parseInt(
      response.headers.get("Retry-After") ?? "",
      10,
    );
    const body = spotify.ErrorResponse.safeParse(
      await response.json().catch(() => null),
    );
    const kind =
      body.success && body.data.error.reason === "QUOTA_EXCEEDED"
        ? "quota-exceeded"
        : "rate-limited";
    throw new SpotifyError(
      kind,
      `${path} returned 429`,
      Number.isNaN(retryAfter) ? undefined : retryAfter,
    );
  }

  if (response.status >= 500) {
    throw new SpotifyError(
      "unavailable",
      `${path} returned ${response.status}`,
    );
  }

  return response;
}

function unexpected(path: string, response: Response): SpotifyError {
  return new SpotifyError("unavailable", `${path} returned ${response.status}`);
}

export async function getCurrentlyPlaying(
  env: Env,
): Promise<spotify.CurrentlyPlaying | null> {
  const path = "/me/player/currently-playing";
  const response = await get(env, path);

  // nothing playing
  if (response.status === 204) {
    return null;
  }
  if (!response.ok) {
    throw unexpected(path, response);
  }

  return spotify.CurrentlyPlaying.parse(await response.json());
}

export async function getLastPlayed(
  env: Env,
): Promise<spotify.PlayHistory | null> {
  const path = "/me/player/recently-played?limit=1";
  const response = await get(env, path);

  if (!response.ok) {
    throw unexpected(path, response);
  }

  const { items } = spotify.RecentlyPlayed.parse(await response.json());
  return items[0] ?? null;
}

export async function getPlaylistName(
  env: Env,
  id: string,
): Promise<string | null> {
  const path = `/playlists/${encodeURIComponent(id)}?fields=name`;
  const response = await get(env, path);

  // private or removed playlists can't be read
  if (response.status === 403 || response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw unexpected(path, response);
  }

  return spotify.Playlist.parse(await response.json()).name;
}

export async function getArtistImages(
  env: Env,
  ids: readonly string[],
): Promise<Map<string, spotify.Image[]>> {
  const images = new Map<string, spotify.Image[]>();

  for (let start = 0; start < ids.length; start += MAX_ARTIST_IDS) {
    const batch = ids.slice(start, start + MAX_ARTIST_IDS);
    const path = `/artists?ids=${batch.map((id) => encodeURIComponent(id)).join(",")}`;
    const response = await get(env, path);

    if (!response.ok) {
      throw unexpected(path, response);
    }

    const { artists } = spotify.Artists.parse(await response.json());
    for (const artist of artists) {
      if (artist) {
        images.set(artist.id, artist.images);
      }
    }
  }

  return images;
}
