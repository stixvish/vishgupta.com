export type SpotifyErrorKind =
  "auth" | "rate-limited" | "quota-exceeded" | "unavailable";

export class SpotifyError extends Error {
  readonly kind: SpotifyErrorKind;
  readonly retryAfterSeconds: number | undefined;

  constructor(
    kind: SpotifyErrorKind,
    message: string,
    retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "SpotifyError";
    this.kind = kind;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
