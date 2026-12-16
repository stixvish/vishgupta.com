import { SpotifyError } from "./errors.ts";
import * as spotify from "./schemas.ts";

const TOKEN_URL = "https://accounts.spotify.com/api/token";

const ACCESS_TOKEN_KEY = "spotify:access-token";
const REFRESH_TOKEN_KEY = "spotify:refresh-token";

// stop using a token this many seconds before it actually expires
const EXPIRY_MARGIN_SECONDS = 60;
// kv's minimum expiration
const MIN_KV_TTL_SECONDS = 60;

export async function getAccessToken(env: Env): Promise<string> {
  const cached = await env.CACHE.get(ACCESS_TOKEN_KEY);
  if (cached) {
    return cached;
  }

  // prefer a refresh token spotify rotated to; fall back to the original secret
  const refreshToken =
    (await env.CACHE.get(REFRESH_TOKEN_KEY)) ?? env.SPOTIFY_REFRESH_TOKEN;

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`)}`,
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  });

  if (!response.ok) {
    throw new SpotifyError(
      "auth",
      `token refresh failed with status ${response.status}`,
    );
  }

  const token = spotify.TokenResponse.parse(await response.json());

  await env.CACHE.put(ACCESS_TOKEN_KEY, token.access_token, {
    expirationTtl: Math.max(
      MIN_KV_TTL_SECONDS,
      token.expires_in - EXPIRY_MARGIN_SECONDS,
    ),
  });

  if (token.refresh_token) {
    await env.CACHE.put(REFRESH_TOKEN_KEY, token.refresh_token);
  }

  return token.access_token;
}

export async function forgetAccessToken(env: Env): Promise<void> {
  await env.CACHE.delete(ACCESS_TOKEN_KEY);
}
