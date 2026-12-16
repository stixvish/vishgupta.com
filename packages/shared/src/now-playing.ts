import { z } from "zod";

const Image = z.object({
  url: z.url(),
  width: z.number().int().positive(),
});

const Artist = z.object({
  name: z.string(),
  url: z.url(),
  images: z.array(Image),
});

const Track = z.object({
  name: z.string(),
  url: z.url(),
  artists: z.array(Artist).min(1),
  album: z.object({
    name: z.string(),
    url: z.url(),
    images: z.array(Image),
    totalTracks: z.number().int().positive(),
  }),
  durationMs: z.number().int().nonnegative(),
  trackNumber: z.number().int().positive(),
  discNumber: z.number().int().positive(),
});

const Context = z.object({
  type: z.enum(["playlist", "album", "artist", "liked-songs"]),
  name: z.string(),
  url: z.url().nullable(),
});

const Playback = z.object({
  track: Track,
  context: Context.nullable(),
  progressMs: z.number().int().nonnegative(),
  fetchedAt: z.iso.datetime(),
});

export const NowPlaying = z.discriminatedUnion("status", [
  Playback.extend({ status: z.literal("playing") }),
  Playback.extend({ status: z.literal("paused") }),
  z.object({
    status: z.literal("recent"),
    track: Track,
    context: Context.nullable(),
    playedAt: z.iso.datetime(),
  }),
]);

export type NowPlaying = z.infer<typeof NowPlaying>;
