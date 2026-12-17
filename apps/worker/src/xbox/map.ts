import { Game, type GamingActivity, GamingProfile } from "@vishgupta/shared";
import { z } from "zod";
import type { AccountSettings, Presence, Titles } from "./schemas.ts";

export const MAX_RECENT = 5;
// the xbox dashboard; it shows in presence whenever the console is on
const HOME_TITLE_ID = "750323071";
const AVATAR_SIZE = 424;

// what the cron stores: recent games keep their title id so the route can find art for "playing"
export const StoredTitle = z.object({
  titleId: z.string(),
  game: Game,
  lastPlayedAt: z.iso.datetime(),
});
export type StoredTitle = z.infer<typeof StoredTitle>;

export const XboxSnapshot = z.object({
  profile: GamingProfile,
  recent: z.array(StoredTitle).max(MAX_RECENT),
  syncedAt: z.iso.datetime(),
});
export type XboxSnapshot = z.infer<typeof XboxSnapshot>;

// "EA SPORTS™ Madden NFL 27" → "EA SPORTS Madden NFL 27", "NBA 2K27 (XBOX Series X|S)" → "NBA 2K27"
export function cleanName(name: string): string {
  return name
    .replace(/[™®©]/g, "")
    .replace(/\s*\((xbox|windows)[^)]*\)\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

// store images arrive as http, which an https page can't load
export function toHttps(url: string | null): string | null {
  if (url === null) {
    return null;
  }
  const https = url.replace(/^http:\/\//, "https://");
  return URL.canParse(https) ? https : null;
}

export function toProfile(settings: AccountSettings): GamingProfile {
  const setting = (id: string) =>
    settings.find((entry) => entry.id === id)?.value ?? "";
  const gamertag = setting("Gamertag");
  if (gamertag === "") {
    throw new Error("xbox account has no gamertag");
  }
  const picture = setting("GameDisplayPicRaw");
  return {
    platform: "xbox",
    name: gamertag,
    // the raw picture url already ends in &format=png; it also takes a square size
    avatarUrl:
      picture === ""
        ? null
        : toHttps(`${picture}&w=${AVATAR_SIZE}&h=${AVATAR_SIZE}`),
    url: `https://www.xbox.com/play/user/${encodeURIComponent(gamertag)}`,
  };
}

export function toRecent(titles: Titles): StoredTitle[] {
  return titles
    .filter((title) => title.type === "Game" && title.titleHistory.visible)
    .map((title) => ({
      titleId: title.titleId,
      game: {
        platform: "xbox" as const,
        name: cleanName(title.name),
        imageUrl: toHttps(title.displayImage),
      },
      // normalise to millisecond precision; xbox sends seven fractional digits
      lastPlayedAt: new Date(title.titleHistory.lastTimePlayed).toISOString(),
    }))
    .toSorted((a, b) => b.lastPlayedAt.localeCompare(a.lastPlayedAt))
    .slice(0, MAX_RECENT);
}

export function toSnapshot(
  settings: AccountSettings,
  titles: Titles,
  syncedAt: Date,
): XboxSnapshot {
  return {
    profile: toProfile(settings),
    recent: toRecent(titles),
    syncedAt: syncedAt.toISOString(),
  };
}

// the game in the foreground, if any; known games reuse their stored name and art
export function toPlaying(
  presence: Presence,
  recent: StoredTitle[],
): Game | null {
  const title = presence.devices
    .flatMap((device) => device.titles)
    .find((entry) => entry.placement === "Full" && entry.id !== HOME_TITLE_ID);
  if (title === undefined) {
    return null;
  }
  const known = recent.find((entry) => entry.titleId === title.id);
  return (
    known?.game ?? {
      platform: "xbox",
      name: cleanName(title.name),
      imageUrl: null,
    }
  );
}

export function toActivity(
  snapshot: XboxSnapshot,
  playing: Game | null,
): GamingActivity {
  return {
    profiles: [snapshot.profile],
    playing,
    recent: snapshot.recent.map(({ game, lastPlayedAt }) => ({
      game,
      lastPlayedAt,
    })),
    syncedAt: snapshot.syncedAt,
  };
}
