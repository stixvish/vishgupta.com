import { describe, expect, it } from "vitest";
import {
  home,
  MADDEN_ID,
  madden,
  offline,
  online,
  PICTURE,
  settings,
  title,
} from "../test/xbox.ts";
import {
  cleanName,
  MAX_RECENT,
  toHttps,
  toPlaying,
  toProfile,
  toRecent,
} from "./map.ts";

describe("cleanName", () => {
  it.each([
    { raw: "EA SPORTS™ Madden NFL 27", clean: "EA SPORTS Madden NFL 27" },
    { raw: "NBA 2K27 (XBOX Series X|S)", clean: "NBA 2K27" },
    { raw: "Forza Horizon 6 (Windows)", clean: "Forza Horizon 6" },
    { raw: "Halo® Infinite", clean: "Halo Infinite" },
    { raw: "Grand Theft Auto VI", clean: "Grand Theft Auto VI" },
    { raw: "Some Game (Deluxe Edition)", clean: "Some Game (Deluxe Edition)" },
  ])("$raw → $clean", ({ raw, clean }) => {
    expect(cleanName(raw)).toBe(clean);
  });
});

describe("toHttps", () => {
  it("upgrades http", () => {
    expect(toHttps("http://store-images.s-microsoft.com/a")).toBe(
      "https://store-images.s-microsoft.com/a",
    );
  });

  it("returns null for missing or broken urls", () => {
    expect(toHttps(null)).toBeNull();
    expect(toHttps("not a url")).toBeNull();
  });
});

describe("toProfile", () => {
  it("builds the profile from the gamertag and picture", () => {
    expect(toProfile(settings())).toEqual({
      platform: "xbox",
      name: "StixVish",
      avatarUrl: `${PICTURE}&w=424&h=424`,
      url: "https://www.xbox.com/play/user/StixVish",
    });
  });

  it("never includes the real name", () => {
    expect(JSON.stringify(toProfile(settings()))).not.toContain("Real Name");
  });

  it("encodes gamertags with spaces", () => {
    expect(toProfile(settings({ Gamertag: "Major Nelson" })).url).toBe(
      "https://www.xbox.com/play/user/Major%20Nelson",
    );
  });

  it("has no avatar without a picture", () => {
    expect(toProfile(settings({ GameDisplayPicRaw: "" })).avatarUrl).toBeNull();
  });

  it("fails without a gamertag", () => {
    expect(() => toProfile(settings({ Gamertag: "" }))).toThrow();
  });
});

describe("toRecent", () => {
  it("keeps visible games only", () => {
    const titles = [
      title({ titleId: "1", name: "A Game" }),
      title({ titleId: "2", name: "Netflix", type: "App" }),
      title({ titleId: "3", name: "Hidden Game", visible: false }),
    ];
    expect(toRecent(titles).map((entry) => entry.game.name)).toEqual([
      "A Game",
    ]);
  });

  it("puts the newest first and keeps only a few", () => {
    const titles = Array.from({ length: MAX_RECENT + 2 }, (_, i) =>
      title({
        titleId: String(i),
        name: `Game ${i}`,
        lastTimePlayed: `2026-12-0${i + 1}T12:00:00Z`,
      }),
    );
    const names = toRecent(titles).map((entry) => entry.game.name);
    expect(names).toHaveLength(MAX_RECENT);
    expect(names[0]).toBe(`Game ${MAX_RECENT + 1}`);
  });

  it("normalises timestamps and upgrades art", () => {
    const [entry] = toRecent([title()]);
    expect(entry?.lastPlayedAt).toBe("2026-12-17T05:17:40.021Z");
    expect(entry?.game.imageUrl).toBe(
      "https://store-images.s-microsoft.com/image/apps.madden",
    );
  });
});

describe("toPlaying", () => {
  const recent = toRecent([title()]);

  it("finds the game in the foreground", () => {
    expect(toPlaying(online(home, madden), recent)?.name).toBe(
      "EA SPORTS Madden NFL 27",
    );
  });

  it("reuses the stored art for a known game", () => {
    expect(toPlaying(online(home, madden), recent)?.imageUrl).toBe(
      "https://store-images.s-microsoft.com/image/apps.madden",
    );
  });

  it("falls back to presence for a game not yet synced", () => {
    const newGame = { id: "999", name: "Brand New Game™", placement: "Full" };
    expect(toPlaying(online(home, newGame), recent)).toEqual({
      platform: "xbox",
      name: "Brand New Game",
      imageUrl: null,
    });
  });

  it("ignores the dashboard", () => {
    expect(toPlaying(online(home), recent)).toBeNull();
  });

  it("ignores games in the background", () => {
    expect(
      toPlaying(online({ ...madden, placement: "Background" }), recent),
    ).toBeNull();
  });

  it("is null while offline", () => {
    expect(toPlaying(offline, recent)).toBeNull();
  });

  it("matches by title id, not name", () => {
    const renamed = {
      id: MADDEN_ID,
      name: "Something Else",
      placement: "Full",
    };
    expect(toPlaying(online(renamed), recent)?.name).toBe(
      "EA SPORTS Madden NFL 27",
    );
  });
});
