import { describe, expect, it } from "vitest";
import { context, remoteTrack } from "../test/spotify.ts";
import { playlistIdToLookUp, toContext, toTrack } from "./map.ts";

const LIKED_SONGS_ID = "37i9dQZF1F5p3rmiWPIYgZ";

describe("toContext", () => {
  const track = remoteTrack();

  it("maps liked songs from the known contexts", () => {
    expect(toContext(context("playlist", LIKED_SONGS_ID), track, null)).toEqual(
      {
        type: "liked-songs",
        name: "Liked Songs",
        url: null,
      },
    );
  });

  it("names an album context after the track's album", () => {
    expect(toContext(context("album", "al1"), track, null)).toEqual({
      type: "album",
      name: "Album",
      url: "https://open.spotify.com/album/al1",
    });
  });

  it("names an artist context after the matching artist", () => {
    expect(toContext(context("artist", "a1"), track, null)).toEqual({
      type: "artist",
      name: "Artist",
      url: "https://open.spotify.com/artist/a1",
    });
  });

  it("uses the looked-up playlist name", () => {
    expect(toContext(context("playlist", "p1"), track, "Road Trip")).toEqual({
      type: "playlist",
      name: "Road Trip",
      url: "https://open.spotify.com/playlist/p1",
    });
  });

  it("drops a playlist it couldn't name", () => {
    expect(toContext(context("playlist", "p1"), track, null)).toBeNull();
  });

  it("drops an album that isn't the track's", () => {
    expect(toContext(context("album", "other"), track, null)).toBeNull();
  });

  it("drops unknown context types", () => {
    expect(toContext(context("show", "s1"), track, null)).toBeNull();
  });
});

describe("playlistIdToLookUp", () => {
  it("returns the id of a regular playlist", () => {
    expect(playlistIdToLookUp(context("playlist", "p1"))).toBe("p1");
  });

  it("skips playlists already in the known contexts", () => {
    expect(playlistIdToLookUp(context("playlist", LIKED_SONGS_ID))).toBeNull();
  });

  it("skips non-playlist contexts", () => {
    expect(playlistIdToLookUp(context("album", "al1"))).toBeNull();
  });
});

describe("toTrack", () => {
  it("drops images without a width", () => {
    const track = remoteTrack({
      album: {
        ...remoteTrack().album,
        images: [
          { url: "https://i.scdn.co/image/sized", width: 640 },
          { url: "https://i.scdn.co/image/unsized", width: null },
        ],
      },
    });
    expect(toTrack(track, new Map()).album.images).toEqual([
      { url: "https://i.scdn.co/image/sized", width: 640 },
    ]);
  });

  it("attaches artist images from the lookup", () => {
    const images = [{ url: "https://i.scdn.co/image/artist-320", width: 320 }];
    expect(
      toTrack(remoteTrack(), new Map([["a1", images]])).artists[0]?.images,
    ).toEqual(images);
  });

  it("gives artists without a lookup result no images", () => {
    expect(toTrack(remoteTrack(), new Map()).artists[0]?.images).toEqual([]);
  });
});
