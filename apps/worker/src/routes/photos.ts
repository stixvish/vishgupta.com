import type { Photos } from "@vishgupta/shared";
import { z } from "zod";
import { toPhotos } from "../photos/map.ts";
import { Gallery } from "../photos/schemas.ts";
import type { RouteHandler } from "./handler.ts";
import { error, hasQuery, json } from "./respond.ts";

export const GALLERY_KEY = "gallery";

// the gallery changes rarely, by hand
const TTL_SECONDS = 10 * 60;

export const photos: RouteHandler = async (request, env) => {
  if (hasQuery(request)) {
    return error(400, "query parameters are not supported");
  }
  const gallery = await readGallery(env);
  if (gallery === null) {
    return error(500, "gallery is unavailable");
  }
  return json(
    { photos: toPhotos(gallery, env.IMAGES_ORIGIN) } satisfies Photos,
    200,
    TTL_SECONDS,
  );
};

// the value is edited by hand in the dashboard, so every way it can be wrong gets its own log
async function readGallery(env: Env): Promise<Gallery | null> {
  const text = await env.CONTENT.get(GALLERY_KEY);
  if (text === null) {
    console.error(`no "${GALLERY_KEY}" key in the content namespace`);
    return null;
  }

  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (err) {
    console.error("gallery is not valid json", err);
    return null;
  }

  const result = Gallery.safeParse(value);
  if (!result.success) {
    console.error(
      `gallery doesn't match the schema:\n${z.prettifyError(result.error)}`,
    );
    return null;
  }
  return result.data;
}
