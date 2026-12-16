import { z } from "zod";

// --- building blocks ---

const ExternalUrls = z.object({
  spotify: z.url(),
});

export const Image = z.object({
  url: z.url(),
  // spotify occasionally omits dimensions; the mapper drops those images
  width: z.number().int().positive().nullable(),
});
export type Image = z.infer<typeof Image>;

const Artist = z.object({
  id: z.string(),
  name: z.string(),
  external_urls: ExternalUrls,
});

const Album = z.object({
  uri: z.string(),
  name: z.string(),
  external_urls: ExternalUrls,
  images: z.array(Image),
  total_tracks: z.number().int().positive(),
});

// local files have no spotify page, id or artwork, so only `is_local` is guaranteed
const RemoteTrack = z.object({
  is_local: z.literal(false),
  name: z.string(),
  external_urls: ExternalUrls,
  artists: z.array(Artist).min(1),
  album: Album,
  duration_ms: z.number().int().nonnegative(),
  track_number: z.number().int().positive(),
  disc_number: z.number().int().positive(),
});
export type RemoteTrack = z.infer<typeof RemoteTrack>;

const LocalTrack = z.object({
  is_local: z.literal(true),
});

export const Track = z.discriminatedUnion("is_local", [
  RemoteTrack,
  LocalTrack,
]);
export type Track = z.infer<typeof Track>;

export const Context = z.object({
  // kept as a string: spotify uses more types than we handle (show, collection, ...)
  type: z.string(),
  uri: z.string(),
  // liked songs and some contexts may not link anywhere
  external_urls: z.object({ spotify: z.url().optional() }),
});
export type Context = z.infer<typeof Context>;

// --- endpoint responses ---

export const TokenResponse = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().int().positive(),
  // only present when spotify rotates the refresh token
  refresh_token: z.string().min(1).optional(),
});

export const CurrentlyPlaying = z.object({
  is_playing: z.boolean(),
  progress_ms: z.number().int().nonnegative().nullable(),
  currently_playing_type: z.string(),
  context: Context.nullable(),
  // a track, an episode, or null; the mapper parses it with `Track` only when currently_playing_type is "track"
  item: z.unknown(),
});
export type CurrentlyPlaying = z.infer<typeof CurrentlyPlaying>;

export const PlayHistory = z.object({
  played_at: z.iso.datetime(),
  track: Track,
  context: Context.nullable(),
});
export type PlayHistory = z.infer<typeof PlayHistory>;

export const RecentlyPlayed = z.object({
  items: z.array(PlayHistory),
});

export const Playlist = z.object({
  name: z.string(),
});

export const Artists = z.object({
  artists: z.array(
    z
      .object({
        id: z.string(),
        images: z.array(Image),
      })
      // spotify returns null in place of any id it can't find
      .nullable(),
  ),
});

export const ErrorResponse = z.object({
  error: z.object({
    // "QUOTA_EXCEEDED" for quota errors; absent for short-term rate limits
    reason: z.string().optional(),
  }),
});
