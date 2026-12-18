import type { Health } from "@vishgupta/shared";
import { authenticate } from "./access.ts";
import { getGallery } from "./gallery/editor.ts";
import { syncAlbum } from "./gallery/sync.ts";
import { error, json } from "./respond.ts";

export default {
  async fetch(request, env) {
    const caller = await authenticate(request, env);
    if (caller === null) {
      return error(403, "forbidden");
    }

    const { pathname } = new URL(request.url);
    if (pathname === "/api/health") {
      return json({ ok: true } satisfies Health);
    }
    if (pathname === "/api/whoami") {
      return json(caller);
    }
    if (pathname === "/api/gallery" && request.method === "GET") {
      return getGallery(env);
    }
    return error(404, "not found");
  },
  async scheduled(_controller, env) {
    try {
      await syncAlbum(env);
    } catch (err) {
      console.error("album sync failed", err);
      throw err;
    }
  },
} satisfies ExportedHandler<Env>;
