import { XboxError } from "./errors.ts";
import {
  Account,
  type AccountSettings,
  Presence,
  TitleHistory,
  type Titles,
} from "./schemas.ts";

const BASE_URL = "https://api.xbl.io/v2";

async function get(env: Env, path: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      headers: {
        "X-Authorization": env.OPENXBL_API_KEY,
        Accept: "application/json",
      },
    });
  } catch (cause) {
    throw new XboxError("unavailable", `fetching ${path} failed`, { cause });
  }

  if (response.status === 401 || response.status === 403) {
    throw new XboxError(
      "auth",
      `${path} returned ${response.status}; check the openxbl key`,
    );
  }
  if (response.status === 429) {
    throw new XboxError("rate-limited", `${path} returned 429`);
  }
  if (!response.ok) {
    throw new XboxError("unavailable", `${path} returned ${response.status}`);
  }
  return response.json();
}

export async function getAccountSettings(env: Env): Promise<AccountSettings> {
  const { content } = Account.parse(await get(env, "/account"));
  return content.profileUsers[0].settings;
}

export async function getPresence(env: Env): Promise<Presence> {
  return Presence.parse(await get(env, "/presence")).content;
}

export async function getTitles(env: Env): Promise<Titles> {
  return TitleHistory.parse(await get(env, "/player/titleHistory")).content
    .titles;
}
