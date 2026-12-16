export function feed(...items: string[]): string {
  return `<?xml version='1.0' encoding='utf-8'?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:letterboxd="https://letterboxd.com" xmlns:tmdb="https://themoviedb.org">
  <channel>
    <title>Letterboxd - stixvish</title>
    ${items.join("\n")}
  </channel>
</rss>`;
}

const POSTER = `<p><img src="https://a.ltrbxd.com/resized/film-poster/the-drama-0-600-0-900-crop.jpg?v=1"/></p>`;

interface DiaryOptions {
  guid?: string;
  title?: string;
  year?: string;
  // null leaves the tag out, as letterboxd does for unrated films
  rating?: string | null;
  liked?: string;
  rewatch?: string;
  watchedDate?: string;
  // the html inside the cdata
  description?: string;
}

export function diaryItem(options: DiaryOptions = {}): string {
  const {
    guid = "letterboxd-review-1",
    title = "The Drama",
    year = "2026",
    rating = "3.5",
    liked = "No",
    rewatch = "No",
    watchedDate = "2026-08-07",
    description = `${POSTER} <p>A good film.</p>`,
  } = options;
  return `<item>
  <title>${title}, ${year}</title>
  <link>https://letterboxd.com/stixvish/film/the-drama/</link>
  <guid isPermaLink="false">${guid}</guid>
  <letterboxd:watchedDate>${watchedDate}</letterboxd:watchedDate>
  <letterboxd:rewatch>${rewatch}</letterboxd:rewatch>
  <letterboxd:filmTitle>${title}</letterboxd:filmTitle>
  <letterboxd:filmYear>${year}</letterboxd:filmYear>
  ${rating === null ? "" : `<letterboxd:memberRating>${rating}</letterboxd:memberRating>`}
  <letterboxd:memberLike>${liked}</letterboxd:memberLike>
  <description><![CDATA[ ${description} ]]></description>
</item>`;
}

export const listItem = `<item>
  <title>Oscars watchlist</title>
  <link>https://letterboxd.com/stixvish/list/oscars-watchlist/</link>
  <guid isPermaLink="false">letterboxd-list-1</guid>
  <description><![CDATA[ <p>Films to see.</p> ]]></description>
</item>`;
