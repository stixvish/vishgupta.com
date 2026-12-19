import type { Health } from "@vishgupta/shared";
import { authenticate } from "./access.ts";
import { getGallery, putEdits } from "./gallery/editor.ts";
import { syncAlbum } from "./gallery/sync.ts";
import { error, json } from "./respond.ts";
import { putStatus } from "./status/route.ts";

export default {
  async fetch(request, env) {
    const caller = await authenticate(request, env);
    if (caller === null) {
      return error(403, "forbidden");
    }

    const { pathname } = new URL(request.url);
    // service tokens are for the phone's status reports; nothing else here answers them
    if (caller.kind === "service" && pathname !== "/api/status") {
      return error(403, "service tokens may only report the status");
    }
    if (pathname === "/api/health") {
      return json({ ok: true } satisfies Health);
    }
    if (pathname === "/api/whoami") {
      return json(caller);
    }
    if (pathname === "/api/gallery" && request.method === "GET") {
      return getGallery(env);
    }
    if (pathname === "/api/gallery/edits" && request.method === "PUT") {
      // service tokens are for automations; only people edit the gallery
      return putEdits(request, env);
    }
    if (pathname === "/api/status" && request.method === "PUT") {
      return putStatus(request, env);
    }
    if (pathname.startsWith("/api/")) {
      return error(404, "not found");
    }
    // everything else is the editor page, reached only after the access check above
    const file = await env.ASSETS.fetch(request);
    const response = new Response(file.body, file);
    response.headers.set("Cache-Control", "no-store");
    return response;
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
