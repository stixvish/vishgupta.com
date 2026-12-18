import type { APIError } from "@vishgupta/shared";

// admin responses must never be cached anywhere
const NO_STORE = { "Cache-Control": "no-store" };

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

export function error(status: number, message: string): Response {
  return json({ error: message } satisfies APIError, status);
}
