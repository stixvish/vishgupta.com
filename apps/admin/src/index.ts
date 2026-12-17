import type { APIError, Health } from "@vishgupta/shared";
import { authenticate } from "./access.ts";
import { syncAlbum } from "./gallery/sync.ts";

// admin responses must never be cached anywhere
const NO_STORE = { "Cache-Control": "no-store" };

export default {
  async fetch(request, env) {
    const caller = await authenticate(request, env);
    if (caller === null) {
      return Response.json({ error: "forbidden" } satisfies APIError, {
        status: 403,
        headers: NO_STORE,
      });
    }

    const { pathname } = new URL(request.url);
    if (pathname === "/api/health") {
      return Response.json({ ok: true } satisfies Health, {
        headers: NO_STORE,
      });
    }
    if (pathname === "/api/whoami") {
      return Response.json(caller, { headers: NO_STORE });
    }
    return Response.json({ error: "not found" } satisfies APIError, {
      status: 404,
      headers: NO_STORE,
    });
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
