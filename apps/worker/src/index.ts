import type { APIError } from "@vishgupta/shared";
import { runJobs } from "./jobs.ts";
import type { RouteHandler } from "./routes/handler.ts";
import { health } from "./routes/health.ts";
import { nowPlaying } from "./routes/now-playing.ts";

const routes: Record<string, RouteHandler> = {
  "/api/health": health,
  "/api/now-playing": nowPlaying,
};

export default {
  fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const route = routes[pathname];

    if (route) {
      return route(request, env, ctx);
    }

    return Response.json({ error: "not found" } satisfies APIError, {
      status: 404,
    });
  },
  async scheduled(_controller, env) {
    await runJobs(env);
  },
} satisfies ExportedHandler<Env>;
