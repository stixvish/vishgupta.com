import type { APIError } from "@vishgupta/shared";

export const ERROR_TTL_SECONDS = 15;

export function json(
  body: unknown,
  status: number,
  ttlSeconds: number,
  retryAfterSeconds?: number,
): Response {
  const headers = new Headers({
    "Cache-Control": `public, max-age=${ttlSeconds}`,
  });
  if (retryAfterSeconds !== undefined) {
    headers.set("Retry-After", String(retryAfterSeconds));
  }
  return Response.json(body, { status, headers });
}

export function error(
  status: number,
  message: string,
  retryAfterSeconds?: number,
): Response {
  return json(
    { error: message } satisfies APIError,
    status,
    ERROR_TTL_SECONDS,
    retryAfterSeconds,
  );
}

// every distinct query string is its own cache entry, so routes refuse them
export function hasQuery(request: Request): boolean {
  return new URL(request.url).search !== "";
}
