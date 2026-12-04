import { ApiError, parseApiError } from "@/lib/errors";

export interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  onUnauthorized?: () => void;
}

let globalUnauthorizedHandler: (() => void) | null = null;

export function setGlobalUnauthorizedHandler(handler: (() => void) | null): void {
  globalUnauthorizedHandler = handler;
}

async function parseResponseBody(res: Response): Promise<unknown> {
  if (res.status === 204) {
    return undefined;
  }
  const text = await res.text();
  if (!text) {
    return undefined;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

export async function rawRequest<T>(url: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, onUnauthorized, ...rest } = options;

  const finalHeaders = new Headers(headers);
  finalHeaders.set("Accept", "application/json");

  let serializedBody: BodyInit | undefined;
  if (body instanceof FormData) {
    serializedBody = body;
  } else if (body !== undefined) {
    if (!finalHeaders.has("Content-Type")) {
      finalHeaders.set("Content-Type", "application/json");
    }
    serializedBody = JSON.stringify(body);
  }

  let res: Response;
  try {
    res = await fetch(url, {
      ...rest,
      headers: finalHeaders,
      body: serializedBody,
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError({
      status: 0,
      code: "ERR_NETWORK",
      message: "Network connection interrupted. Check your connection and retry.",
    });
  }

  const parsed = await parseResponseBody(res);

  if (!res.ok) {
    const apiErr = parseApiError(res.status, parsed, res.statusText);
    const isAuthFailure =
      res.status === 401 ||
      (res.status === 403 && apiErr.code === "ERR_INVALID_API_KEY");
    if (isAuthFailure) {
      if (onUnauthorized) {
        onUnauthorized();
      } else if (globalUnauthorizedHandler) {
        globalUnauthorizedHandler();
      }
    }
    throw apiErr;
  }

  return parsed as T;
}

/**
 * Call an authenticated FastAPI endpoint through the Next.js BFF proxy (/api/proxy/*).
 * Path should be relative to /api/v1, e.g. "applications?status=IN_REVIEW".
 */
export async function apiClient<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const cleanPath = path.replace(/^\/+/, "");
  return rawRequest<T>(`/api/proxy/${cleanPath}`, options);
}
