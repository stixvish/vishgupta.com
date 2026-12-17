export type XboxErrorKind = "auth" | "rate-limited" | "unavailable";

export class XboxError extends Error {
  constructor(
    readonly kind: XboxErrorKind,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}
