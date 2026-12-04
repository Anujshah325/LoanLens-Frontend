import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DEFAULT_MAX_FILE_BYTES,
  MAX_FILES_PER_SUBMISSION,
  postToPresignedUrl,
  validateUploadFileClient,
} from "@/lib/upload-transfer";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("validateUploadFileClient", () => {
  it("accepts valid PDF and gates JPEG/PNG behind imagesEnabled", () => {
    const pdf = new File(["%PDF-1.4"], "bank.pdf", { type: "application/pdf" });
    const jpg = new File(["\xff\xd8\xff"], "kyc.jpg", { type: "image/jpeg" });

    expect(
      validateUploadFileClient(pdf, { currentCount: 0, imagesEnabled: false }),
    ).toEqual({ ok: true, contentType: "application/pdf" });

    expect(
      validateUploadFileClient(jpg, { currentCount: 0, imagesEnabled: false }).ok,
    ).toBe(false);

    expect(
      validateUploadFileClient(jpg, { currentCount: 0, imagesEnabled: true }),
    ).toEqual({ ok: true, contentType: "image/jpeg" });
  });

  it("rejects empty files, oversized files, and >= 50 files per submission", () => {
    const empty = new File([], "empty.pdf", { type: "application/pdf" });
    expect(
      validateUploadFileClient(empty, { currentCount: 0, imagesEnabled: false }).ok,
    ).toBe(false);

    const big = {
      name: "huge.pdf",
      type: "application/pdf",
      size: DEFAULT_MAX_FILE_BYTES + 1,
    } as File;
    expect(
      validateUploadFileClient(big, { currentCount: 0, imagesEnabled: false }).ok,
    ).toBe(false);

    const normal = new File(["%PDF"], "extra.pdf", { type: "application/pdf" });
    expect(
      validateUploadFileClient(normal, {
        currentCount: MAX_FILES_PER_SUBMISSION,
        imagesEnabled: false,
      }).ok,
    ).toBe(false);
  });
});

describe("postToPresignedUrl (S3 Presigned POST)", () => {
  it("appends S3 fields BEFORE file in FormData and sends HTTP POST", async () => {
    let capturedMethod = "";
    let capturedUrl = "";
    let capturedKeys: string[] = [];

    class MockXHR {
      withCredentials = false;
      status = 204;
      responseText = "";
      upload: { onprogress?: (e: ProgressEvent) => void } = {};
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;

      open(method: string, url: string) {
        capturedMethod = method;
        capturedUrl = url;
      }

      send(body: FormData) {
        capturedKeys = Array.from(body.keys());
        this.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 100 } as ProgressEvent);
        this.onload?.();
      }
    }

    vi.stubGlobal("XMLHttpRequest", MockXHR);

    const progressSpy = vi.fn();
    const file = new File(["%PDF-test"], "statement.pdf", { type: "application/pdf" });

    await postToPresignedUrl(
      {
        url: "https://minio.local/loanlens",
        fields: { key: "submissions/1/files/2.pdf", "Content-Type": "application/pdf", policy: "abc" },
      },
      file,
      progressSpy,
    );

    expect(capturedMethod).toBe("POST");
    expect(capturedUrl).toBe("https://minio.local/loanlens");
    expect(capturedKeys).toEqual(["key", "Content-Type", "policy", "file"]);
    expect(progressSpy).toHaveBeenCalledWith(50);
    expect(progressSpy).toHaveBeenCalledWith(100);
  });
});
