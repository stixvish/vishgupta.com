import {
  GALLERY_EDITS_KEY,
  GALLERY_SYNCED_KEY,
  GalleryEdits,
  type Photos,
  SyncedGallery,
} from "@vishgupta/shared";
import { z } from "zod";
import { listPhotos } from "../photos/map.ts";
import type { RouteHandler } from "./handler.ts";
import { error, hasQuery, json } from "./respond.ts";

// the sync runs every ten minutes, so the list can't change faster than that
const TTL_SECONDS = 10 * 60;

type Stored<T> = { status: "found"; value: T } | { status: "missing" } | { status: "broken" };

export const photos: RouteHandler = async (request, env) => {
  if (hasQuery(request)) {
    return error(400, "query parameters are not supported");
  }
  const [synced, edits] = await Promise.all([
    readStored(env, GALLERY_SYNCED_KEY, SyncedGallery),
    readStored(env, GALLERY_EDITS_KEY, GalleryEdits),
  ]);
  if (synced.status === "missing") {
    console.error(`no "${GALLERY_SYNCED_KEY}" key yet; has the album sync run?`);
  }
  if (synced.status !== "found" || edits.status === "broken") {
    return error(500, "gallery is unavailable");
  }
  // no edits yet is normal: every photo is waiting for alt text
  const list = listPhotos(
    synced.value.photos,
    edits.status === "found" ? edits.value : {},
    env.IMAGES_ORIGIN,
  );
  return json({ photos: list } satisfies Photos, 200, TTL_SECONDS);
};

// a kv value read through its schema; every way it can be wrong gets its own log
async function readStored<T extends z.ZodType>(
  env: Env,
  key: string,
  schema: T,
): Promise<Stored<z.output<T>>> {
  const text = await env.CONTENT.get(key);
  if (text === null) {
    return { status: "missing" };
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (err) {
    console.error(`"${key}" is not valid json`, err);
    return { status: "broken" };
  }
  const result = schema.safeParse(value);
  if (!result.success) {
    console.error(`"${key}" doesn't match the schema:\n${z.prettifyError(result.error)}`);
    return { status: "broken" };
  }
  return { status: "found", value: result.data };
}
