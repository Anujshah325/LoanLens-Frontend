import { apiClient } from "@/lib/api-client";
import { ApiError, parseApiError } from "@/lib/errors";
import type {
  DocumentType,
  PresignedUploadResponse,
  SubmissionFileView,
} from "@/lib/types";

export const DEFAULT_MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB (M04 §5)
export const MAX_FILES_PER_SUBMISSION = 50;

export function getAcceptedMimeTypes(imagesEnabled: boolean): readonly string[] {
  return imagesEnabled
    ? ["application/pdf", "image/jpeg", "image/png"]
    : ["application/pdf"];
}

export function inferFileContentType(file: File): string {
  const rawType = file.type.trim().toLowerCase();
  if (rawType) {
    return rawType;
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  return "";
}

export function validateUploadFileClient(
  file: File,
  options: {
    currentCount: number;
    imagesEnabled: boolean;
    maxBytes?: number;
  },
): { ok: true; contentType: string } | { ok: false; message: string } {
  if (options.currentCount >= MAX_FILES_PER_SUBMISSION) {
    return {
      ok: false,
      message: `Maximum ${MAX_FILES_PER_SUBMISSION} files allowed per submission.`,
    };
  }
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_FILE_BYTES;
  if (file.size <= 0) {
    return { ok: false, message: `"${file.name}" is empty (0 bytes).` };
  }
  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return {
      ok: false,
      message: `"${file.name}" exceeds the ${maxMb} MB file size limit.`,
    };
  }
  const contentType = inferFileContentType(file);
  const allowed = getAcceptedMimeTypes(options.imagesEnabled);
  if (!allowed.includes(contentType)) {
    const label = options.imagesEnabled ? "PDF, JPEG, or PNG" : "PDF only (images unlock in P1-15)";
    return {
      ok: false,
      message: `Unsupported file type for "${file.name}". Accepted: ${label}.`,
    };
  }
  return { ok: true, contentType };
}

function sendXhrFormData(options: {
  url: string;
  formData: FormData;
  withCredentials: boolean;
  onProgress?: (pct: number) => void;
}): Promise<{ status: number; responseText: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", options.url, true);
    xhr.withCredentials = options.withCredentials;

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
        options.onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      options.onProgress?.(100);
      resolve({ status: xhr.status, responseText: xhr.responseText });
    };

    xhr.onerror = () => {
      reject(
        new ApiError({
          status: 0,
          code: "ERR_STORAGE",
          message: "Upload failed due to a network or S3/MinIO CORS error.",
        }),
      );
    };

    xhr.send(options.formData);
  });
}

export async function postToPresignedUrl(
  upload: { url: string; fields: Record<string, string> },
  file: File,
  onProgress?: (pct: number) => void,
): Promise<void> {
  const formData = new FormData();
  // S3 presigned POST requires policy/credential/Content-Type fields strictly BEFORE file (F05 §4).
  for (const [k, v] of Object.entries(upload.fields)) {
    formData.append(k, v);
  }
  formData.append("file", file);

  const res = await sendXhrFormData({
    url: upload.url,
    formData,
    withCredentials: false,
    onProgress,
  });

  if (res.status < 200 || res.status >= 300) {
    throw new ApiError({
      status: res.status || 502,
      code: "ERR_STORAGE",
      message: `Storage rejected file upload (${res.status}).`,
    });
  }
}

export async function uploadSubmissionFile(params: {
  applicationId: string;
  submissionId: string;
  file: File;
  contentType: string;
  declaredDocType?: DocumentType | null;
  localUploadMode: boolean;
  onProgress?: (pct: number) => void;
}): Promise<{ fileId: string }> {
  if (params.localUploadMode) {
    const formData = new FormData();
    formData.append("file", params.file);
    if (params.declaredDocType) {
      formData.append("declared_doc_type", params.declaredDocType);
    }
    const url = `/api/proxy/applications/${encodeURIComponent(
      params.applicationId,
    )}/submissions/${encodeURIComponent(params.submissionId)}/files/upload`;

    const res = await sendXhrFormData({
      url,
      formData,
      withCredentials: true,
      onProgress: params.onProgress,
    });
    let parsed: unknown = null;
    try {
      parsed = res.responseText ? JSON.parse(res.responseText) : null;
    } catch {
      parsed = null;
    }
    if (res.status < 200 || res.status >= 300) {
      throw parseApiError(res.status, parsed, "Direct upload failed.");
    }
    const view = parsed as SubmissionFileView;
    return { fileId: view.id };
  }

  const presigned = await apiClient<PresignedUploadResponse>(
    `applications/${encodeURIComponent(params.applicationId)}/submissions/${encodeURIComponent(
      params.submissionId,
    )}/files/presigned-url`,
    {
      method: "POST",
      body: {
        original_filename: params.file.name,
        content_type: params.contentType,
        declared_doc_type: params.declaredDocType ?? null,
      },
    },
  );

  await postToPresignedUrl(presigned.upload, params.file, params.onProgress);
  return { fileId: presigned.file_id };
}
