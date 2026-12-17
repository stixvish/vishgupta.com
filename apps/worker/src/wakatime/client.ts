import { WakaTimeError } from "./errors.ts";
import { CurrentUser, Stats, Summaries } from "./schemas.ts";

const BASE_URL = "https://wakatime.com/api/v1/users/current";

async function get(env: Env, path: string): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      headers: { Authorization: `Bearer ${env.WAKATIME_TOKEN}` },
      // wakatime sometimes rate limits with a 302 instead of a 429
      redirect: "manual",
    });
  } catch (cause) {
    throw new WakaTimeError("unavailable", `fetching ${path} failed`, {
      cause,
    });
  }

  if (response.status === 401 || response.status === 403) {
    throw new WakaTimeError(
      "auth",
      `${path} returned ${response.status}; regenerate the token`,
    );
  }
  if (
    response.status === 429 ||
    (response.status >= 300 && response.status < 400)
  ) {
    throw new WakaTimeError(
      "rate-limited",
      `${path} returned ${response.status}`,
    );
  }
  if (!response.ok) {
    throw new WakaTimeError(
      "unavailable",
      `${path} returned ${response.status}`,
    );
  }
  return response;
}

export async function getWeekStats(env: Env): Promise<Stats["data"]> {
  const response = await get(env, "/stats/last_7_days");
  if (response.status === 202) {
    throw new WakaTimeError("not-ready", "stats are still being calculated");
  }
  const { data } = Stats.parse(await response.json());
  if (!data.is_up_to_date) {
    throw new WakaTimeError(
      "not-ready",
      "stats are out of date and refreshing",
    );
  }
  return data;
}

// days are in my wakatime timezone, oldest first
export async function getDailyTotals(env: Env): Promise<Summaries["data"]> {
  const query = new URLSearchParams({ range: "Last 30 Days" });
  const response = await get(env, `/summaries?${query}`);
  return Summaries.parse(await response.json()).data;
}

export async function getLastActiveAt(env: Env): Promise<string | null> {
  const response = await get(env, "");
  return CurrentUser.parse(await response.json()).data.last_heartbeat_at;
}
