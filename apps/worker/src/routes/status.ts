import { STATUS_KEY, type Status, StoredStatus } from "@vishgupta/shared";
import { readStored } from "../store.ts";
import type { RouteHandler } from "./handler.ts";
import { error, hasQuery, json } from "./respond.ts";

// the phone reports every two hours; three missed reports in a row means it's gone quiet
const STALE_AFTER_MS = 6 * 60 * 60 * 1000;
// a focus change shows up within a minute
const TTL_SECONDS = 60;
const UNKNOWN: Status = { presence: null, since: null };

// what visitors may see: nothing once the phone is quiet, and a start time only while working
export function toStatus(stored: StoredStatus, now: Date): Status {
  if (now.getTime() - Date.parse(stored.checkedAt) > STALE_AFTER_MS) {
    return UNKNOWN;
  }
  return {
    presence: stored.presence,
    since: stored.presence === "work" ? stored.since : null,
  };
}

export const status: RouteHandler = async (request, env) => {
  if (hasQuery(request)) {
    return error(400, "query parameters are not supported");
  }
  const stored = await readStored(env, STATUS_KEY, StoredStatus);
  // missing or broken, the widget just shows nothing; a broken value is already logged
  const body = stored.status === "found" ? toStatus(stored.value, new Date()) : UNKNOWN;
  return json(body satisfies Status, 200, TTL_SECONDS);
};
