import type { DiaryEntry, RecentlyWatched, Review } from "@vishgupta/shared";
import { decodeHTML } from "entities";
import type { DiaryItem } from "./schemas.ts";

export const MAX_ENTRIES = 5;

const REVIEW_GUID_PREFIX = "letterboxd-review-";
const POSTER_SRC = /<img[^>]+src="([^"]+)"/;
const POSTER_PARAGRAPH = /<p>\s*<img[^>]*>\s*<\/p>/;
const SPOILER_NOTE =
  /<p>\s*<em>This review may contain spoilers\.<\/em>\s*<\/p>/;

export function toPosterUrl(description: string | undefined): string | null {
  const src = description?.match(POSTER_SRC)?.[1];
  if (src === undefined) {
    return null;
  }
  const url = decodeHTML(src);
  return URL.canParse(url) ? url : null;
}

// the description is html: a poster paragraph, an optional spoiler note, then the review
export function toReview(item: DiaryItem): Review | null {
  if (
    !item.guid.startsWith(REVIEW_GUID_PREFIX) ||
    item.description === undefined
  ) {
    return null;
  }
  const html = item.description.replace(POSTER_PARAGRAPH, "");
  const spoilers = SPOILER_NOTE.test(html);
  const text = html
    .replace(SPOILER_NOTE, "")
    .replace(/<br\s*\/?>/g, "\n")
    .replace(/<\/p>\s*<p>/g, "\n\n")
    .replace(/<[^>]+>/g, "");
  // decode last, so an escaped "&lt;3" becomes "<3" instead of being stripped as a tag
  const decoded = decodeHTML(text).trim();
  return decoded === "" ? null : { text: decoded, spoilers };
}

export function toEntry(item: DiaryItem): DiaryEntry {
  return {
    film: {
      title: item["letterboxd:filmTitle"],
      year: item["letterboxd:filmYear"] ?? null,
      posterUrl: toPosterUrl(item.description),
    },
    url: item.link,
    watchedOn: item["letterboxd:watchedDate"],
    rating: item["letterboxd:memberRating"] ?? null,
    liked: item["letterboxd:memberLike"] ?? false,
    rewatch: item["letterboxd:rewatch"] ?? false,
    review: toReview(item),
  };
}

export function toRecentlyWatched(
  items: DiaryItem[],
  syncedAt: Date,
): RecentlyWatched {
  const entries = items
    .map(toEntry)
    // newest watch first; the sort is stable, so same-day watches keep the feed's order
    .toSorted((a, b) => b.watchedOn.localeCompare(a.watchedOn))
    .slice(0, MAX_ENTRIES);
  return { entries, syncedAt: syncedAt.toISOString() };
}
