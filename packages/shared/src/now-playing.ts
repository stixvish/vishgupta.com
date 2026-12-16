import { z } from "zod";

const Artist = z.object({
  name: z.string(),
  url: z.url(),
  imageUrl: z.url().nullable(),
});

const Track = z.object({
  name: z.string(),
  url: z.url(),
  artists: z.array(Artist).min(1),
  album: z.object({
    name: z.string(),
    url: z.url(),
    imageUrl: z.url().nullable(),
  }),
  durationMs: z.number().int().nonnegative(),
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
