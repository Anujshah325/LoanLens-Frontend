import type { ErrorEnvelope } from "@/lib/types";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | null;
  readonly details: Record<string, unknown>;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    requestId?: string | null;
    details?: Record<string, unknown>;
  }) {
    super(params.message);
    this.name = "ApiError";
    this.status = params.status;
    this.code = params.code;
    this.requestId = params.requestId ?? null;
    this.details = params.details ?? {};
  }
}

export function isErrorEnvelope(body: unknown): body is ErrorEnvelope {
  if (typeof body !== "object" || body === null) {
    return false;
  }
  const record = body as Record<string, unknown>;
  const err = record.error;
  if (typeof err !== "object" || err === null) {
    return false;
  }
  const errRecord = err as Record<string, unknown>;
  return typeof errRecord.code === "string" && typeof errRecord.message === "string";
}

export function parseApiError(status: number, body: unknown, fallbackMessage?: string): ApiError {
  if (isErrorEnvelope(body)) {
    return new ApiError({
      status,
      code: body.error.code,
      message: body.error.message,
      requestId: typeof body.error.request_id === "string" ? body.error.request_id : null,
      details:
        typeof body.error.details === "object" && body.error.details !== null
          ? body.error.details
          : {},
    });
  }

  return new ApiError({
    status,
    code: `HTTP_${status}`,
    message: fallbackMessage || `Request failed with status ${status}.`,
  });
}

const FRIENDLY_BY_CODE: Record<string, string> = {
  ERR_UNAUTHENTICATED: "Your session is missing or expired. Sign in with your API key.",
  ERR_INVALID_API_KEY: "Invalid or deactivated API key. Check your key or contact an Admin.",
  ERR_FORBIDDEN: "Your role is not permitted to perform this action.",
  ERR_RATE_LIMITED: "Rate limit reached — please wait a few seconds before retrying.",
  ERR_STORAGE: "Document storage is temporarily unavailable.",
  ERR_BACKEND_UNREACHABLE: "LoanLens API server is unreachable right now.",
};

export function formatApiErrorMessage(err: ApiError): string {
  return err.message || FRIENDLY_BY_CODE[err.code] || "An unexpected error occurred.";
}
