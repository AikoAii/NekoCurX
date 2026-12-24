export type NkxErrorCode =
  | "INVALID_RIFF_HEADER"
  | "INVALID_ANI_HEADER"
  | "MISSING_ANIMATION_CHUNK"
  | "INVALID_ICON_DATA"
  | "UNSUPPORTED_FORMAT"
  | "INVALID_XCURSOR_DATA"
  | "INVALID_ZIP"
  | "ZIP_ENCRYPTED"
  | "ZIP_TOO_LARGE"
  | "EMPTY_ZIP"
  | "LIMIT_EXCEEDED"
  | "INTERNAL_ERROR";

export class NkxError extends Error {
  readonly code: NkxErrorCode;
  readonly detail?: string;

  constructor(code: NkxErrorCode, message: string, detail?: string) {
    super(detail ? `${message} (${detail})` : message);
    this.name = "NkxError";
    this.code = code;
    this.detail = detail;
  }
}

export function isNkxError(err: unknown): err is NkxError {
  return err instanceof NkxError;
}
