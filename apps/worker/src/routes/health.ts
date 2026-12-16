import type { Health } from "@vishgupta/shared";
import type { RouteHandler } from "./handler";

export const health: RouteHandler = () =>
  Response.json({ ok: true } satisfies Health, {
    headers: { "Cache-Control": "no-store" },
  });
