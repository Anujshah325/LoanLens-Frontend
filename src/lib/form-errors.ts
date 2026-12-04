import type { FieldPath, FieldValues, UseFormSetError } from "react-hook-form";

import { ApiError, formatApiErrorMessage } from "@/lib/errors";

export interface MappedFormErrorResult {
  bannerMessage: string | null;
  isInvalidState: boolean;
}

/**
 * Bind backend FastAPI LoanLensError details onto React Hook Form fields cleanly.
 */
export function applyApiFormErrors<TFieldValues extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<TFieldValues>,
  allowedFields: ReadonlySet<string>,
): MappedFormErrorResult {
  if (!(error instanceof ApiError)) {
    return {
      bannerMessage: error instanceof Error ? error.message : "Request failed.",
      isInvalidState: false,
    };
  }

  let mappedAnyField = false;
  const details = error.details;

  if (
    (error.code === "ERR_TICKET_OUT_OF_RANGE" || error.code === "ERR_VALIDATION") &&
    typeof details.field === "string" &&
    allowedFields.has(details.field)
  ) {
    setError(details.field as FieldPath<TFieldValues>, {
      type: "server",
      message: error.message,
    });
    mappedAnyField = true;
  }

  if (error.code === "ERR_DUPLICATE_EXTERNAL_REF" && allowedFields.has("external_ref")) {
    setError("external_ref" as FieldPath<TFieldValues>, {
      type: "server",
      message: error.message,
    });
    mappedAnyField = true;
  }

  if (
    error.code === "ERR_POLICY_PROFILE_NOT_FOUND" &&
    allowedFields.has("policy_profile_key")
  ) {
    setError("policy_profile_key" as FieldPath<TFieldValues>, {
      type: "server",
      message: error.message,
    });
    mappedAnyField = true;
  }

  if (error.code === "ERR_VALIDATION" && Array.isArray(details.fields)) {
    for (const item of details.fields) {
      if (typeof item !== "object" || item === null) continue;
      const rec = item as { loc?: unknown; msg?: unknown };
      const loc = Array.isArray(rec.loc) ? rec.loc.map(String) : [];
      const candidate = loc.at(-1);
      const msg = typeof rec.msg === "string" ? rec.msg : error.message;
      if (candidate && allowedFields.has(candidate)) {
        setError(candidate as FieldPath<TFieldValues>, {
          type: "server",
          message: msg,
        });
        mappedAnyField = true;
      }
    }
  }

  return {
    bannerMessage: mappedAnyField ? null : formatApiErrorMessage(error),
    isInvalidState: error.code === "ERR_INVALID_STATE",
  };
}
