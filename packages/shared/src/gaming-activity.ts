import { z } from "zod";

export const Game = z.object({
  platform: z.enum(["xbox", "steam"]),
  name: z.string(),
  imageUrl: z.url().nullable(),
});
export type Game = z.infer<typeof Game>;

export const RecentGame = z.object({
  game: Game,
  lastPlayedAt: z.iso.datetime(),
});
export type RecentGame = z.infer<typeof RecentGame>;

export const GamingProfile = z.object({
  platform: z.enum(["xbox", "steam"]),
  // gamertag on xbox
  name: z.string(),
  // null when no picture is set
  avatarUrl: z.url().nullable(),
  url: z.url(),
});
export type GamingProfile = z.infer<typeof GamingProfile>;

export const GamingActivity = z.object({
  profiles: z.array(GamingProfile),
  // what i'm playing right now; null when not playing, or when the live check failed
  playing: Game.nullable(),
  // newest first
  recent: z.array(RecentGame).max(5),
  syncedAt: z.iso.datetime(),
});
export type GamingActivity = z.infer<typeof GamingActivity>;
