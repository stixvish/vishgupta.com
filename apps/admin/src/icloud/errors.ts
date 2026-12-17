export type ICloudErrorKind = "not-public" | "rejected" | "unavailable";

export class ICloudError extends Error {
  constructor(
    readonly kind: ICloudErrorKind,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}
