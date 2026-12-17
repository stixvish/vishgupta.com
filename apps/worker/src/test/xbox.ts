import type { AccountSettings, Presence, Titles } from "../xbox/schemas.ts";

export const MADDEN_ID = "1962870476";
export const HOME_ID = "750323071";
export const PICTURE =
  "https://images-eds-ssl.xboxlive.com/image?url=abc&format=png";

// the account's { id, value } list; RealName is there so tests can prove it never leaks
export function settings(
  overrides: Record<string, string> = {},
): AccountSettings {
  const values = {
    Gamertag: "StixVish",
    GameDisplayPicRaw: PICTURE,
    RealName: "Real Name",
    ...overrides,
  };
  return Object.entries(values).map(([id, value]) => ({ id, value }));
}

interface TitleOptions {
  titleId?: string;
  name?: string;
  type?: string;
  displayImage?: string | null;
  lastTimePlayed?: string;
  visible?: boolean;
}

// defaults copy your real madden entry
export function title({
  titleId = MADDEN_ID,
  name = "EA SPORTS™ Madden NFL 27",
  type = "Game",
  displayImage = "http://store-images.s-microsoft.com/image/apps.madden",
  lastTimePlayed = "2026-12-17T05:17:40.0213653Z",
  visible = true,
}: TitleOptions = {}): Titles[number] {
  return {
    titleId,
    name,
    type,
    displayImage,
    titleHistory: { lastTimePlayed, visible },
  };
}

export const home = { id: HOME_ID, name: "Home", placement: "Background" };
export const madden = {
  id: MADDEN_ID,
  name: "Madden NFL 27",
  placement: "Full",
};

export function online(
  ...titles: { id: string; name: string; placement: string }[]
): Presence {
  return { state: "Online", devices: [{ titles }] };
}

export const offline: Presence = { state: "Offline", devices: [] };

// openxbl wraps every response as { content, code }
export function body(content: unknown) {
  return { content, code: 200 };
}
