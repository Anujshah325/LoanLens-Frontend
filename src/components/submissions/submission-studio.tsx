"use client";

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CopyPlus,
  FilePlus2,
  FileText,
  Info,
  Loader2,
  Lock,
  Trash2,
  UploadCloud,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApplicationStatusBadge } from "@/components/ui/status-pills";
import { ApiError, formatApiErrorMessage } from "@/lib/errors";
import { applicationStatusLabel, severityLabel } from "@/lib/labels";
import { formatDocTypeLabel } from "@/lib/policy-utils";
import {
  queryKeys,
  useApplication,
  useCompleteSubmission,
  useDeleteSubmissionFile,
  useOpenSubmission,
  usePolicyDetail,
  useSubmissions,
} from "@/lib/queries";
import {
  ApplicationStatus,
  DocumentType,
  SubmissionFileStatus,
  SubmissionStatus,
  type SubmissionFileView,
  type SubmissionView,
} from "@/lib/types";
import {
  getAcceptedMimeTypes,
  uploadSubmissionFile,
  validateUploadFileClient,
} from "@/lib/upload-transfer";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";

const ALL_UPLOADABLE_DOC_TYPES: readonly DocumentType[] = [
  DocumentType.BANK_STATEMENT,
  DocumentType.GST_RETURN,
  DocumentType.ITR,
  DocumentType.FINANCIAL_STATEMENT,
  DocumentType.BUREAU_REPORT,
  DocumentType.KYC,
  DocumentType.LOAN_STATEMENT,
  DocumentType.APPLICATION_FORM,
  DocumentType.OTHER,
];

interface ActiveUpload {
  tempId: string;
  filename: string;
  declaredDocType: DocumentType | null;
  progress: number;
  error: string | null;
}

export function SubmissionStudio({ applicationId }: { applicationId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const imagesEnabled = process.env.NEXT_PUBLIC_IMAGES_ENABLED === "true";
  const localUploadMode = process.env.NEXT_PUBLIC_LOCAL_UPLOAD === "true";
  const acceptedMimeAttr = getAcceptedMimeTypes(imagesEnabled).join(",");

  const { data: app, isLoading: appLoading, error: appError } = useApplication(applicationId);
  const { data: submissions = [], isLoading: subsLoading } = useSubmissions(
    applicationId,
    Boolean(app),
  );
  const { data: policyDetail } = usePolicyDetail(app?.policy_profile_key ?? "");

  const openMutation = useOpenSubmission(applicationId);
  const openSub: SubmissionView | undefined = submissions.find(
    (s) => s.status === SubmissionStatus.PENDING_UPLOAD,
  );
  const deleteFileMutation = useDeleteSubmissionFile(applicationId, openSub?.id ?? "");
  const completeMutation = useCompleteSubmission(applicationId, openSub?.id ?? "");

  const carryCandidates = useMemo(
    () =>
      submissions.filter(
        (s) =>
          s.status !== SubmissionStatus.PENDING_UPLOAD &&
          s.files.some((f) => f.status === SubmissionFileStatus.VALID),
      ),
    [submissions],
  );

  const [selectedCarryId, setSelectedCarryId] = useState<string>("");
  const [customDocType, setCustomDocType] = useState<DocumentType>(DocumentType.KYC);
  const [activeUploads, setActiveUploads] = useState<ActiveUpload[]>([]);
  const [missingFileIds, setMissingFileIds] = useState<Set<string>>(new Set());
  const [studioError, setStudioError] = useState<string | null>(null);

  if (appLoading || subsLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="h-24 animate-pulse rounded-lg border border-border-subtle bg-surface" />
        <div className="h-64 animate-pulse rounded-lg border border-border-subtle bg-surface" />
      </div>
    );
  }

  if (appError || !app) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <Card>
          <CardContent className="space-y-3 py-8 text-center">
            <h1 className="text-base font-semibold text-ink-primary">Application Not Found</h1>
            <p className="text-sm text-ink-secondary">
              {appError instanceof ApiError ? formatApiErrorMessage(appError) : "Cannot load case."}
            </p>
            <Link href="/applications">
              <Button size="sm" variant="outline">
                Back to Applications
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isTerminal =
    app.status === ApplicationStatus.REFERRED_FOR_SANCTION ||
    app.status === ApplicationStatus.REJECTED;

  const effectiveCarryId = selectedCarryId || carryCandidates[0]?.id || "";
  const requiredDocs = policyDetail?.content.required_documents ?? [];

  async function handleOpenSubmission(carryFromId: string | null) {
    setStudioError(null);
    setMissingFileIds(new Set());
    try {
      await openMutation.mutateAsync(carryFromId);
    } catch (err) {
      setStudioError(
        err instanceof ApiError ? formatApiErrorMessage(err) : "Could not open submission.",
      );
    }
  }

  async function handleFileSelect(
    fileList: FileList | null,
    declaredDocType: DocumentType | null,
  ) {
    if (!fileList || !openSub) {
      return;
    }
    setStudioError(null);
    const files = Array.from(fileList);
    let currentCount = openSub.files.length + activeUploads.length;

    for (const file of files) {
      const check = validateUploadFileClient(file, {
        currentCount,
        imagesEnabled,
      });
      if (!check.ok) {
        setStudioError(check.message);
        continue;
      }
      currentCount += 1;
      const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setActiveUploads((prev) => [
        ...prev,
        {
          tempId,
          filename: file.name,
          declaredDocType,
          progress: 5,
          error: null,
        },
      ]);

      try {
        await uploadSubmissionFile({
          applicationId: app!.id,
          submissionId: openSub.id,
          file,
          contentType: check.contentType,
          declaredDocType,
          localUploadMode,
          onProgress: (pct) => {
            setActiveUploads((prev) =>
              prev.map((u) => (u.tempId === tempId ? { ...u, progress: pct } : u)),
            );
          },
        });
        setActiveUploads((prev) => prev.filter((u) => u.tempId !== tempId));
        await queryClient.invalidateQueries({ queryKey: queryKeys.submissions(app!.id) });
      } catch (err) {
        const msg =
          err instanceof ApiError ? formatApiErrorMessage(err) : `Failed uploading ${file.name}.`;
        setActiveUploads((prev) =>
          prev.map((u) => (u.tempId === tempId ? { ...u, error: msg } : u)),
        );
      }
    }
  }

  async function handleRemoveFile(file: SubmissionFileView) {
    if (!openSub) return;
    setStudioError(null);
    try {
      await deleteFileMutation.mutateAsync(file.id);
      setMissingFileIds((prev) => {
        const next = new Set(prev);
        next.delete(file.id);
        return next;
      });
    } catch (err) {
      setStudioError(
        err instanceof ApiError ? formatApiErrorMessage(err) : "Could not remove file.",
      );
    }
  }

  async function handleComplete() {
    if (!openSub) return;
    setStudioError(null);
    setMissingFileIds(new Set());
    try {
      await completeMutation.mutateAsync();
      router.push(`/applications/${app!.id}`);
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.code === "ERR_UPLOAD_NOT_FOUND" &&
        Array.isArray(err.details.missing_file_ids)
      ) {
        setMissingFileIds(new Set(err.details.missing_file_ids.map(String)));
      }
      setStudioError(
        err instanceof ApiError ? formatApiErrorMessage(err) : "Failed completing submission.",
      );
    }
  }

  const inFlightUploads = activeUploads.some((u) => u.error === null);
  const carriedCount = openSub?.files.filter((f) => f.carried_from_file_id !== null).length ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border-subtle pb-4">
        <div className="space-y-1">
          <Link
            href={`/applications/${app.id}`}
            className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary hover:text-accent"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to {app.business_name}
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-ink-primary">
              Upload documents
            </h1>
            <ApplicationStatusBadge status={app.status} />
          </div>
          <p className="text-xs text-ink-muted">
            <span className="font-mono">{app.external_ref ?? app.id}</span> · Policy{" "}
            <span className="font-mono">{app.policy_profile_key}</span>
            {localUploadMode ? " · Local upload (dev)" : ""}
          </p>
        </div>
      </div>

      {isTerminal ? (
        <Card>
          <CardContent className="flex items-center gap-3 py-8 text-sm text-ink-secondary">
            <Lock className="h-5 w-5 text-ink-muted" aria-hidden="true" />
            <span>
              This application has been decided ({applicationStatusLabel(app.status)}), so no new
              documents can be added.
            </span>
          </CardContent>
        </Card>
      ) : (
        <>
          {(app.status === ApplicationStatus.IN_REVIEW ||
            app.status === ApplicationStatus.PROCESSING) ? (
            <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Submitting a new version replaces the current one and restarts the analysis from
                scratch.
              </span>
            </div>
          ) : null}

          {studioError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{studioError}</span>
            </div>
          ) : null}

          {!openSub ? (
            <Card>
              <CardHeader>
                <CardTitle>Start a document upload</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <p className="text-ink-secondary">
                  Upload one combined PDF, separate labelled documents, or a mix of both.
                </p>

                {carryCandidates.length > 0 ? (
                  <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-ink-primary">
                          Re-use files from an earlier version (recommended)
                        </p>
                        <p className="text-xs text-ink-secondary">
                          Keeps the files that were already accepted, so you only add or replace
                          what changed.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <select
                        aria-label="Source submission to carry forward"
                        value={effectiveCarryId}
                        onChange={(e) => setSelectedCarryId(e.target.value)}
                        className="h-9 rounded-md border border-border-strong bg-white px-3 text-xs font-mono text-ink-primary"
                      >
                        {carryCandidates.map((sub) => {
                          const validCount = sub.files.filter(
                            (f) => f.status === SubmissionFileStatus.VALID,
                          ).length;
                          return (
                            <option key={sub.id} value={sub.id}>
                              Submission v{sub.version_no} ({validCount} valid files)
                            </option>
                          );
                        })}
                      </select>

                      <Button
                        onClick={() => void handleOpenSubmission(effectiveCarryId)}
                        disabled={openMutation.isPending}
                      >
                        <CopyPlus className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {openMutation.isPending
                            ? "Opening..."
                            : "Carry Forward & Open New Version"}
                        </span>
                      </Button>

                      <Button
                        variant="outline"
                        onClick={() => void handleOpenSubmission(null)}
                        disabled={openMutation.isPending}
                      >
                        Start Fresh Version Instead
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    onClick={() => void handleOpenSubmission(null)}
                    disabled={openMutation.isPending}
                  >
                    <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {openMutation.isPending ? "Opening Submission..." : "Open Submission v1"}
                    </span>
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface px-4 py-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-ink-primary">
                    Version {openSub.version_no}
                  </span>
                  <span className="rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] text-sky-800">
                    Draft · not submitted yet
                  </span>
                  {carriedCount > 0 ? (
                    <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] text-blue-800">
                      {carriedCount} carried forward
                    </span>
                  ) : null}
                </div>
                <span className="text-ink-muted">
                  {imagesEnabled
                    ? "Accepted: PDF, JPEG, PNG (max 25 MB each)"
                    : "Accepted: PDF only (max 25 MB each)"}
                </span>
              </div>

              {/* Dual-Mode Panels (D-031) */}
              <div className="grid gap-5 lg:grid-cols-2">
                {/* Mode A: Combined Pack */}
                <Card>
                  <CardHeader>
                    <CardTitle>Option 1 · One combined file</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <p className="text-xs text-ink-secondary">
                      Have everything in one PDF? Upload it as is. LoanLens finds the bank
                      statements, GST returns, ITRs and KYC pages inside it automatically.
                    </p>
                    <label
                      htmlFor="combined-pack-input"
                      className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border-strong bg-canvas px-4 py-8 text-center transition-colors hover:border-accent hover:bg-accent-tint/30"
                    >
                      <UploadCloud className="mb-2 h-6 w-6 text-accent" aria-hidden="true" />
                      <span className="text-xs font-semibold text-ink-primary">
                        Choose file(s)
                      </span>
                      <span className="mt-1 text-[11px] text-ink-muted">
                        Up to 25 MB per file · Max 50 files per submission
                      </span>
                      <input
                        id="combined-pack-input"
                        type="file"
                        accept={acceptedMimeAttr}
                        multiple
                        className="sr-only"
                        onChange={(e) => {
                          void handleFileSelect(e.target.files, null);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </CardContent>
                </Card>

                {/* Mode B: Labelled Individual Documents */}
                <Card>
                  <CardHeader>
                    <CardTitle>Option 2 · Upload each document</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-xs text-ink-secondary">
                      Upload each document against the checklist this policy requires. LoanLens
                      checks each file really is what it is labelled as.
                    </p>

                    <div className="divide-y divide-border-subtle rounded-md border border-border-subtle">
                      {requiredDocs.length === 0 ? (
                        <p className="px-3 py-2 text-xs text-ink-muted">
                          Loading the required documents…
                        </p>
                      ) : (
                        requiredDocs.map((reqDoc) => {
                          const hasMatch = openSub.files.some(
                            (f) => f.declared_doc_type === reqDoc.type,
                          );
                          const inputId = `upload-doc-${reqDoc.type}`;
                          return (
                            <div
                              key={reqDoc.type}
                              className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                            >
                              <div className="flex items-center gap-2">
                                {hasMatch ? (
                                  <CheckCircle2
                                    className="h-4 w-4 text-emerald-700"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <FileText
                                    className="h-4 w-4 text-ink-muted"
                                    aria-hidden="true"
                                  />
                                )}
                                <div>
                                  <p className="font-medium text-ink-primary">
                                    {formatDocTypeLabel(reqDoc.type)}
                                  </p>
                                  <p className="text-[10px] text-ink-muted">
                                    {hasMatch
                                      ? "Uploaded"
                                      : `Required · flagged as ${severityLabel(
                                          reqDoc.severity_if_missing,
                                        ).toLowerCase()} priority if missing`}
                                  </p>
                                </div>
                              </div>

                              <label
                                htmlFor={inputId}
                                className="cursor-pointer rounded border border-border-subtle bg-white px-2.5 py-1 font-medium text-ink-primary hover:bg-muted-well"
                              >
                                Upload
                                <input
                                  id={inputId}
                                  type="file"
                                  accept={acceptedMimeAttr}
                                  multiple
                                  className="sr-only"
                                  onChange={(e) => {
                                    void handleFileSelect(e.target.files, reqDoc.type);
                                    e.target.value = "";
                                  }}
                                />
                              </label>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Additional custom labelled type */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <select
                        aria-label="Additional document type"
                        value={customDocType}
                        onChange={(e) => setCustomDocType(e.target.value as DocumentType)}
                        className="h-8 flex-1 rounded-md border border-border-subtle bg-white px-2.5 text-xs text-ink-primary"
                      >
                        {ALL_UPLOADABLE_DOC_TYPES.map((dt) => (
                          <option key={dt} value={dt}>
                            {formatDocTypeLabel(dt)}
                          </option>
                        ))}
                      </select>
                      <label
                        htmlFor="upload-custom-doc"
                        className="inline-flex h-8 cursor-pointer items-center rounded-md border border-border-subtle bg-white px-3 text-xs font-medium text-ink-primary hover:bg-muted-well"
                      >
                        Upload other document
                        <input
                          id="upload-custom-doc"
                          type="file"
                          accept={acceptedMimeAttr}
                          multiple
                          className="sr-only"
                          onChange={(e) => {
                            void handleFileSelect(e.target.files, customDocType);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Staged Files + In-Flight Uploads */}
              <Card>
                <CardHeader>
                  <CardTitle>
                    Files in this version ({openSub.files.length}
                    {activeUploads.length > 0 ? ` · ${activeUploads.length} uploading` : ""})
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  {openSub.files.length === 0 && activeUploads.length === 0 ? (
                    <p className="p-5 text-xs text-ink-muted">
                      No files yet. Add a combined file or individual documents above.
                    </p>
                  ) : (
                    <div className="divide-y divide-border-subtle">
                      {activeUploads.map((up) => (
                        <div
                          key={up.tempId}
                          className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-ink-primary">{up.filename}</p>
                            {up.error ? (
                              <p className="mt-0.5 text-red-700">{up.error}</p>
                            ) : (
                              <div className="mt-1.5 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-muted-well">
                                <div
                                  className="h-full bg-blue-700 transition-all"
                                  style={{ width: `${up.progress}%` }}
                                />
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {up.error ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveUploads((prev) =>
                                    prev.filter((item) => item.tempId !== up.tempId),
                                  )
                                }
                                className="text-xs font-medium text-red-700 underline"
                              >
                                Dismiss
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-mono text-sky-700">
                                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                                {up.progress}%
                              </span>
                            )}
                          </div>
                        </div>
                      ))}

                      {openSub.files.map((file) => {
                        const isMissingInStorage = missingFileIds.has(file.id);
                        return (
                          <div
                            key={file.id}
                            className={cn(
                              "flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs",
                              isMissingInStorage && "bg-red-50/70",
                            )}
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-[11px] text-ink-muted">
                                  #{file.file_index}
                                </span>
                                <span className="font-medium text-ink-primary">
                                  {file.original_filename ?? file.id.slice(0, 8)}
                                </span>
                                <span className="rounded border border-border-subtle bg-muted-well px-1.5 py-0.5 text-[10px]">
                                  {file.declared_doc_type
                                    ? formatDocTypeLabel(file.declared_doc_type)
                                    : "Combined · auto-detect"}
                                </span>
                                {file.carried_from_file_id ? (
                                  <span className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] text-blue-800">
                                    From earlier version
                                  </span>
                                ) : null}
                                {isMissingInStorage ? (
                                  <span className="rounded border border-red-200 bg-red-100 px-1.5 py-0.5 font-medium text-red-800">
                                    Missing in storage — remove or re-upload
                                  </span>
                                ) : null}
                              </div>
                            </div>

                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => void handleRemoveFile(file)}
                              disabled={deleteFileMutation.isPending}
                              aria-label={`Remove ${file.original_filename ?? file.id}`}
                              title="Remove from this draft (the original upload stays archived)"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
                              <span className="text-red-700">Remove</span>
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Sticky Footer */}
              <div className="sticky bottom-0 z-20 -mx-3 border-t border-border-subtle bg-surface/95 px-4 py-3 backdrop-blur sm:-mx-5 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-ink-secondary">
                    <span className="font-semibold text-ink-primary">
                      {openSub.files.length} {openSub.files.length === 1 ? "file" : "files"}
                    </span>
                    {carriedCount > 0 ? ` (${carriedCount} from an earlier version)` : ""} ready in
                    version {openSub.version_no}
                  </p>
                  <Button
                    type="button"
                    disabled={
                      openSub.files.length === 0 ||
                      inFlightUploads ||
                      completeMutation.isPending
                    }
                    onClick={() => void handleComplete()}
                  >
                    <span>
                      {completeMutation.isPending
                        ? "Submitting…"
                        : "Complete & Submit for Analysis"}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
