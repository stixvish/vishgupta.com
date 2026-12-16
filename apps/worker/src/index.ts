import type { ApiError, Health } from "@vishgupta/shared";

export default {
  fetch(request) {
    const { pathname } = new URL(request.url);

    if (pathname === "/api/health") {
      return Response.json({ ok: true } satisfies Health);
    }

    return Response.json({ error: "not found" } satisfies ApiError, {
      status: 404,
    });
  },
} satisfies ExportedHandler<Env>;
