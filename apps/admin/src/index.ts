import type { APIError, Health } from "@vishgupta/shared";

// admin responses must never be cached anywhere
const NO_STORE = { "Cache-Control": "no-store" };

export default {
  fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/health") {
      return Response.json({ ok: true } satisfies Health, {
        headers: NO_STORE,
      });
    }
    return Response.json({ error: "not found" } satisfies APIError, {
      status: 404,
      headers: NO_STORE,
    });
  },
} satisfies ExportedHandler<Env>;
