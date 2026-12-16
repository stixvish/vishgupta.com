import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { diaryItem, feed, listItem } from "../test/letterboxd.ts";
import { parseDiary } from "./feed.ts";

describe("parseDiary", () => {
  it("parses a diary entry", () => {
    const [item] = parseDiary(feed(diaryItem({ liked: "Yes" })));
    expect(item).toMatchObject({
      "letterboxd:filmTitle": "The Drama",
      "letterboxd:filmYear": 2026,
      "letterboxd:memberRating": 3.5,
      "letterboxd:memberLike": true,
      "letterboxd:rewatch": false,
    });
  });

  it("skips lists", () => {
    expect(parseDiary(feed(listItem, diaryItem()))).toHaveLength(1);
  });

  it("returns an array for a single entry", () => {
    expect(parseDiary(feed(diaryItem()))).toHaveLength(1);
  });

  it("returns nothing for an empty feed", () => {
    expect(parseDiary(feed())).toEqual([]);
  });

  it("keeps numeric titles as strings", () => {
    const [item] = parseDiary(feed(diaryItem({ title: "1917", year: "2019" })));
    expect(item?.["letterboxd:filmTitle"]).toBe("1917");
  });

  it("decodes entities in titles", () => {
    const [item] = parseDiary(
      feed(diaryItem({ title: "White Men Can&#039;t Jump" })),
    );
    expect(item?.["letterboxd:filmTitle"]).toBe("White Men Can't Jump");
  });

  it("leaves out a missing rating", () => {
    const [item] = parseDiary(feed(diaryItem({ rating: null })));
    expect(item?.["letterboxd:memberRating"]).toBeUndefined();
  });

  it("rejects an unexpected yes/no value", () => {
    expect(() => parseDiary(feed(diaryItem({ liked: "Maybe" })))).toThrow(
      ZodError,
    );
  });
});
