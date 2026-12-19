import type { APIError } from "@vishgupta/shared";
import { runJobs } from "./jobs.ts";
import { codingActivity } from "./routes/coding-activity.ts";
import { gamingActivity } from "./routes/gaming-activity.ts";
import type { RouteHandler } from "./routes/handler.ts";
import { health } from "./routes/health.ts";
import { nowPlaying } from "./routes/now-playing.ts";
import { photos } from "./routes/photos.ts";
import { recentlyWatched } from "./routes/recently-watched.ts";
import { status } from "./routes/status.ts";

const routes: Record<string, RouteHandler> = {
  "/api/coding-activity": codingActivity,
  "/api/gaming-activity": gamingActivity,
  "/api/health": health,
  "/api/now-playing": nowPlaying,
  "/api/photos": photos,
  "/api/recently-watched": recentlyWatched,
  "/api/status": status,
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
