import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeEnv } from "../test/env.ts";
import { getArtistImages, getPlaylistName } from "./client.ts";
import { getCachedArtistImages, getCachedPlaylistName } from "./lookups.ts";

vi.mock("./client.ts", () => ({ getPlaylistName: vi.fn(), getArtistImages: vi.fn() }));

const IMAGE = { url: "https://i.scdn.co/image/artist-640", width: 640 };

afterEach(() => {
  vi.resetAllMocks();
});

describe("getCachedPlaylistName", () => {
  it("asks spotify once, then answers from the cache", async () => {
    vi.mocked(getPlaylistName).mockResolvedValueOnce("Late Night");
    const { env } = fakeEnv();
    expect(await getCachedPlaylistName(env, "p1")).toBe("Late Night");
    expect(await getCachedPlaylistName(env, "p1")).toBe("Late Night");
    expect(getPlaylistName).toHaveBeenCalledOnce();
  });

  it("remembers a playlist it can't read, so it isn't looked up all week", async () => {
    vi.mocked(getPlaylistName).mockResolvedValueOnce(null);
    const { env } = fakeEnv();
    expect(await getCachedPlaylistName(env, "private")).toBeNull();
    expect(await getCachedPlaylistName(env, "private")).toBeNull();
    expect(getPlaylistName).toHaveBeenCalledOnce();
  });
});

describe("getCachedArtistImages", () => {
  it("only asks spotify about artists it doesn't have yet", async () => {
    vi.mocked(getArtistImages).mockResolvedValueOnce(new Map([["a2", [IMAGE]]]));
    const { env } = fakeEnv({ "spotify:artist:a1": JSON.stringify([IMAGE]) });
    const images = await getCachedArtistImages(env, ["a1", "a2"]);
    expect(getArtistImages).toHaveBeenCalledWith(env, ["a2"]);
    expect(images.get("a1")).toEqual([IMAGE]);
    expect(images.get("a2")).toEqual([IMAGE]);
  });

  it("caches an artist spotify couldn't find as having no images", async () => {
    vi.mocked(getArtistImages).mockResolvedValueOnce(new Map());
    const { env, store } = fakeEnv();
    const images = await getCachedArtistImages(env, ["gone"]);
    expect(images.get("gone")).toEqual([]);
    expect(store.get("spotify:artist:gone")).toBe("[]");
  });
});
