export type WakaTimeErrorKind =
  "auth" | "not-ready" | "rate-limited" | "unavailable";

export class WakaTimeError extends Error {
  constructor(
    readonly kind: WakaTimeErrorKind,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}
