import type { NowPlaying } from "@vishgupta/shared";
import { getCurrentlyPlaying, getLastPlayed } from "./client.ts";
import { getCachedArtistImages, getCachedPlaylistName } from "./lookups.ts";
import { playlistIdToLookUp, toContext, toTrack } from "./map.ts";
import * as spotify from "./schemas.ts";

// null only when there's nothing to show at all: no current track and no usable history
export async function getNowPlaying(env: Env): Promise<NowPlaying | null> {
  const fetchedAt = new Date().toISOString();
  const current = await getCurrentlyPlaying(env);

  if (current?.currently_playing_type === "track" && current.item !== null) {
    // strict: a track that doesn't match the schema is a real problem (502)
    const track = spotify.Track.parse(current.item);

    if (!track.is_local) {
      const [mappedTrack, context] = await Promise.all([
        resolveTrack(env, track),
        resolveContext(env, current.context, track),
      ]);

      return {
        status: current.is_playing ? "playing" : "paused",
        track: mappedTrack,
        context,
        progressMs: current.progress_ms ?? 0,
        fetchedAt,
      };
    }
  }

  // nothing playing, a podcast or ad, or a local file: fall back to history
  const last = await getLastPlayed(env);
  if (last === null || last.track.is_local) {
    return null;
  }

  const [mappedTrack, context] = await Promise.all([
    resolveTrack(env, last.track),
    resolveContext(env, last.context, last.track),
  ]);

  return {
    status: "recent",
    track: mappedTrack,
    context,
    playedAt: last.played_at,
  };
}

async function resolveTrack(env: Env, track: spotify.RemoteTrack) {
  const artistIds = track.artists.map((artist) => artist.id);
  const artistImages = await getCachedArtistImages(env, artistIds);
  return toTrack(track, artistImages);
}

async function resolveContext(
  env: Env,
  context: spotify.Context | null,
  track: spotify.RemoteTrack,
) {
  const playlistId = playlistIdToLookUp(context);
  const playlistName = playlistId
    ? await getCachedPlaylistName(env, playlistId)
    : null;
  return toContext(context, track, playlistName);
}
