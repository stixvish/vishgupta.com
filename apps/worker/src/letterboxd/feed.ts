import { XMLParser } from "fast-xml-parser";
import { DiaryItem, Feed } from "./schemas.ts";

const parser = new XMLParser({
  // keep every value a string; the schemas decide what becomes a number
  parseTagValue: false,
  // decode &#039; and friends in plain text (cdata is left untouched)
  htmlEntities: true,
  // a feed with a single item still parses as an array
  isArray: (name) => name === "item",
});

export class LetterboxdError extends Error {}

export async function fetchFeed(env: Env): Promise<string> {
  const url = `https://letterboxd.com/${env.LETTERBOXD_USERNAME}/rss/`;
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "User-Agent": "vishgupta.com (+https://vishgupta.com)" },
    });
  } catch (cause) {
    throw new LetterboxdError(`fetching ${url} failed`, { cause });
  }
  if (!response.ok) {
    throw new LetterboxdError(`${url} returned ${response.status}`);
  }
  return response.text();
}

// only diary entries have a watched date; lists and anything else are skipped
export function parseDiary(xml: string): DiaryItem[] {
  return Feed.parse(parser.parse(xml))
    .rss.channel.item.filter((item) => "letterboxd:watchedDate" in item)
    .map((item) => DiaryItem.parse(item));
}
