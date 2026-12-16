import type * as spotify from "../spotify/schemas.ts";

// a minimal valid track; override only what a test cares about
export function remoteTrack(
  overrides: Partial<spotify.RemoteTrack> = {},
): spotify.RemoteTrack {
  return {
    is_local: false,
    name: "Song",
    external_urls: { spotify: "https://open.spotify.com/track/t1" },
    artists: [
      {
        id: "a1",
        name: "Artist",
        external_urls: { spotify: "https://open.spotify.com/artist/a1" },
      },
    ],
    album: {
      uri: "spotify:album:al1",
      name: "Album",
      external_urls: { spotify: "https://open.spotify.com/album/al1" },
      images: [{ url: "https://i.scdn.co/image/album-640", width: 640 }],
      total_tracks: 10,
    },
    duration_ms: 180_000,
    track_number: 1,
    disc_number: 1,
    ...overrides,
  };
}

export function context(type: string, id: string): spotify.Context {
  return {
    type,
    uri: `spotify:${type}:${id}`,
    external_urls: { spotify: `https://open.spotify.com/${type}/${id}` },
  };
}
