import type { NowPlaying } from "@vishgupta/shared";
import type * as spotify from "./schemas.ts";

// the contract's building blocks, taken from NowPlaying itself
type Track = NowPlaying["track"];
type Image = Track["album"]["images"][number];
type Context = NonNullable<
  Extract<NowPlaying, { status: "playing" }>["context"]
>;

// contexts spotify reports in ways we can't describe from the api alone
const KNOWN_CONTEXTS: Record<string, Context> = {
  "spotify:playlist:37i9dQZF1F5p3rmiWPIYgZ": {
    type: "liked-songs",
    name: "Liked Songs",
    url: null,
  },
};

export function toImages(images: readonly spotify.Image[]): Image[] {
  // the contract requires a width; drop images spotify sent without one
  return images.flatMap((image) =>
    image.width === null ? [] : [{ url: image.url, width: image.width }],
  );
}

export function toTrack(
  track: spotify.RemoteTrack,
  artistImages: ReadonlyMap<string, spotify.Image[]>,
): Track {
  return {
    name: track.name,
    url: track.external_urls.spotify,
    artists: track.artists.map((artist) => ({
      name: artist.name,
      url: artist.external_urls.spotify,
      images: toImages(artistImages.get(artist.id) ?? []),
    })),
    album: {
      name: track.album.name,
      url: track.album.external_urls.spotify,
      images: toImages(track.album.images),
      totalTracks: track.album.total_tracks,
    },
    durationMs: track.duration_ms,
    trackNumber: track.track_number,
    discNumber: track.disc_number,
  };
}

// the playlist id to look up a name for, or null if no lookup is needed
export function playlistIdToLookUp(
  context: spotify.Context | null,
): string | null {
  if (context?.type !== "playlist" || KNOWN_CONTEXTS[context.uri]) {
    return null;
  }
  return context.uri.replace("spotify:playlist:", "");
}

export function toContext(
  context: spotify.Context | null,
  track: spotify.RemoteTrack,
  playlistName: string | null,
): Context | null {
  if (context === null) {
    return null;
  }

  const known = KNOWN_CONTEXTS[context.uri];
  if (known) {
    return known;
  }

  const url = context.external_urls.spotify ?? null;

  switch (context.type) {
    case "album":
      // the album context is the track's own album, which already has a name
      return context.uri === track.album.uri
        ? { type: "album", name: track.album.name, url }
        : null;

    case "artist": {
      const artist = track.artists.find(
        (a) => `spotify:artist:${a.id}` === context.uri,
      );
      return artist ? { type: "artist", name: artist.name, url } : null;
    }

    case "playlist":
      return playlistName === null
        ? null
        : { type: "playlist", name: playlistName, url };

    default:
      // shows, collections and anything else we don't describe
      return null;
  }
}
