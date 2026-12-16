import { describe, expect, it } from "vitest";
import { diaryItem, feed } from "../test/letterboxd.ts";
import { parseDiary } from "./feed.ts";
import {
  MAX_ENTRIES,
  toEntry,
  toPosterUrl,
  toRecentlyWatched,
  toReview,
} from "./map.ts";

const POSTER = `<p><img src="https://a.ltrbxd.com/poster.jpg?v=1"/></p>`;

// parse through the real feed code so tests use exactly what the sync sees
function item(options: Parameters<typeof diaryItem>[0] = {}) {
  const [parsed] = parseDiary(feed(diaryItem(options)));
  if (parsed === undefined) {
    throw new Error("fixture did not parse");
  }
  return parsed;
}

describe("toReview", () => {
  it("returns the review as plain text", () => {
    expect(
      toReview(item({ description: `${POSTER} <p>Loved it.</p>` })),
    ).toEqual({
      text: "Loved it.",
      spoilers: false,
    });
  });

  it("flags spoilers and drops the note", () => {
    const description = `${POSTER} <p><em>This review may contain spoilers.</em></p> <p>He dies.</p>`;
    expect(toReview(item({ description }))).toEqual({
      text: "He dies.",
      spoilers: true,
    });
  });

  it("keeps line breaks and paragraphs", () => {
    const description = `${POSTER} <p>One.<br />Two.</p> <p>Three.</p>`;
    expect(toReview(item({ description }))?.text).toBe("One.\nTwo.\n\nThree.");
  });

  it("decodes entities after removing tags", () => {
    const description = `${POSTER} <p>it&#039;s fine &amp; i &lt;3 it</p>`;
    expect(toReview(item({ description }))?.text).toBe("it's fine & i <3 it");
  });

  it("ignores the generic text of entries without a review", () => {
    const description = `${POSTER} <p>Watched on Monday December 15, 2026.</p>`;
    expect(
      toReview(item({ guid: "letterboxd-watch-1", description })),
    ).toBeNull();
  });

  it("returns null for an empty review", () => {
    expect(toReview(item({ description: POSTER }))).toBeNull();
  });
});

describe("toPosterUrl", () => {
  it("extracts and decodes the poster url", () => {
    expect(
      toPosterUrl(`<p><img src="https://a.ltrbxd.com/p.jpg?v=1&amp;w=2"/></p>`),
    ).toBe("https://a.ltrbxd.com/p.jpg?v=1&w=2");
  });

  it("returns null without a poster", () => {
    expect(toPosterUrl("<p>no image</p>")).toBeNull();
    expect(toPosterUrl(undefined)).toBeNull();
  });
});

describe("toEntry", () => {
  it("uses null for a missing rating", () => {
    expect(toEntry(item({ rating: null })).rating).toBeNull();
  });
});

describe("toRecentlyWatched", () => {
  const syncedAt = new Date("2026-12-16T12:00:00.000Z");

  it("sorts by watched date, keeping feed order for ties", () => {
    const items = [
      item({ title: "Logged Late", watchedDate: "2026-02-15" }),
      item({ title: "Same Day A", watchedDate: "2026-06-02" }),
      item({ title: "Same Day B", watchedDate: "2026-06-02" }),
      item({ title: "Newest", watchedDate: "2026-08-07" }),
    ];
    const titles = toRecentlyWatched(items, syncedAt).entries.map(
      (entry) => entry.film.title,
    );
    expect(titles).toEqual([
      "Newest",
      "Same Day A",
      "Same Day B",
      "Logged Late",
    ]);
  });

  it("keeps only the most recent entries", () => {
    const items = Array.from({ length: MAX_ENTRIES + 2 }, (_, i) =>
      item({ watchedDate: `2026-01-${String(i + 1).padStart(2, "0")}` }),
    );
    expect(toRecentlyWatched(items, syncedAt).entries).toHaveLength(
      MAX_ENTRIES,
    );
  });

  it("records when it synced", () => {
    expect(toRecentlyWatched([], syncedAt).syncedAt).toBe(
      "2026-12-16T12:00:00.000Z",
    );
  });
});
