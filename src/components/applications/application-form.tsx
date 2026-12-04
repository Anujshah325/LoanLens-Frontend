"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, ArrowRight, CheckCircle2, Save, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useForm, type FieldError } from "react-hook-form";

import { PolicyGuardrailSummary } from "@/components/policies/policy-guardrail-summary";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { applyApiFormErrors } from "@/lib/form-errors";
import { formatINR } from "@/lib/format";
import {
  useCreateApplication,
  usePatchApplication,
  usePolicies,
} from "@/lib/queries";
import {
  applicationToFormInputs,
  buildApplicationPatchPayload,
  checkPolicyBounds,
  defaultApplicationFormInputs,
  loanApplicationInputSchema,
  toCreateApplicationPayload,
  type LoanApplicationFormInputs,
} from "@/lib/schemas";
import type { ApplicationView } from "@/lib/types";
import { cn } from "@/lib/utils";

const ALLOWED_FIELDS = new Set<string>([
  "external_ref",
  "policy_profile_key",
  "business_name",
  "applicant_name",
  "declared_pan",
  "declared_gstin",
  "requested_amount",
  "requested_tenure_months",
  "requested_interest_rate_annual",
  "declared_monthly_revenue",
  "declared_annual_turnover",
  "declared_existing_emi_total",
  "loan_purpose",
]);

function FormField({
  id,
  label,
  required,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: FieldError;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-xs font-medium text-ink-secondary">
          {label}
          {required ? <span className="ml-0.5 text-red-600">*</span> : null}
        </label>
        {hint ? <span className="font-mono text-[11px] text-ink-muted">{hint}</span> : null}
      </div>
      {children}
      {error?.message ? (
        <p role="alert" className="mt-1 text-xs text-red-700">
          {error.message}
        </p>
      ) : null}
    </div>
  );
}

const INPUT_CLASS =
  "w-full rounded-md border border-border-strong bg-white px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:ring-2 focus:ring-blue-700/20 focus:outline-none disabled:bg-muted-well";

export interface ApplicationFormProps {
  mode: "create" | "edit";
  initialApplication?: ApplicationView;
  onSaved?: (updated: ApplicationView) => void;
  onCancel?: () => void;
}

export function ApplicationForm({
  mode,
  initialApplication,
  onSaved,
  onCancel,
}: ApplicationFormProps) {
  const router = useRouter();
  const { data: policiesData, isLoading: policiesLoading } = usePolicies();
  const policies = useMemo(() => policiesData?.items ?? [], [policiesData?.items]);

  const createMutation = useCreateApplication();
  const patchMutation = usePatchApplication(initialApplication?.id ?? "");
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [submitTarget, setSubmitTarget] = useState<"upload" | "draft">("upload");

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<LoanApplicationFormInputs>({
    resolver: zodResolver(loanApplicationInputSchema),
    defaultValues:
      mode === "edit" && initialApplication
        ? applicationToFormInputs(initialApplication)
        : defaultApplicationFormInputs(""),
  });

  const selectedProfileKey = watch("policy_profile_key");
  const watchedAmount = watch("requested_amount");
  const watchedTenure = watch("requested_tenure_months");
  const watchedRevenue = watch("declared_monthly_revenue");
  const watchedTurnover = watch("declared_annual_turnover");
  const watchedEmi = watch("declared_existing_emi_total");
  const watchedPan = watch("declared_pan");
  const watchedGstin = watch("declared_gstin");

  useEffect(() => {
    if (mode === "create" && !selectedProfileKey && policies.length > 0 && policies[0]) {
      setValue("policy_profile_key", policies[0].profile_key, { shouldValidate: false });
    }
  }, [mode, selectedProfileKey, policies, setValue]);

  const selectedPolicy = policies.find((p) => p.profile_key === selectedProfileKey);
  const bounds = checkPolicyBounds(watchedAmount, watchedTenure, selectedPolicy);

  const panClean = watchedPan.trim().toUpperCase();
  const gstinClean = watchedGstin.trim().toUpperCase();
  const panGstinMismatch =
    panClean.length === 10 && gstinClean.length === 15 && gstinClean.slice(2, 12) !== panClean;

  const isPending = isSubmitting || createMutation.isPending || patchMutation.isPending;

  async function onSubmit(values: LoanApplicationFormInputs) {
    setBannerError(null);
    try {
      if (mode === "create") {
        const created = await createMutation.mutateAsync(toCreateApplicationPayload(values));
        if (submitTarget === "upload") {
          router.push(`/applications/${created.id}/submit`);
        } else {
          router.push(`/applications/${created.id}`);
        }
        return;
      }

      if (!initialApplication) {
        return;
      }
      const patch = buildApplicationPatchPayload(initialApplication, values);
      if (Object.keys(patch).length === 0) {
        onSaved?.(initialApplication);
        return;
      }
      const updated = await patchMutation.mutateAsync(patch);
      onSaved?.(updated);
    } catch (err) {
      const mapped = applyApiFormErrors(err, setError, ALLOWED_FIELDS);
      if (mapped.bannerMessage) {
        setBannerError(mapped.bannerMessage);
      }
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-8">
        {bannerError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{bannerError}</span>
          </div>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>1. Policy Profile & Lender Reference</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="policy_profile_key"
              label="Policy Profile"
              required
              error={errors.policy_profile_key}
            >
              <select
                id="policy_profile_key"
                disabled={isPending || policiesLoading}
                className={INPUT_CLASS}
                aria-invalid={errors.policy_profile_key ? "true" : "false"}
                {...register("policy_profile_key")}
              >
                <option value="">Select active policy profile...</option>
                {policies.map((p) => (
                  <option key={p.profile_key} value={p.profile_key}>
                    {p.name} ({p.profile_key} v{p.version})
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              id="external_ref"
              label="External LOS Reference"
              hint="Optional unique ID"
              error={errors.external_ref}
            >
              <input
                id="external_ref"
                type="text"
                placeholder="LOS-2026-000123"
                disabled={isPending}
                className={cn(INPUT_CLASS, "font-mono")}
                aria-invalid={errors.external_ref ? "true" : "false"}
                {...register("external_ref")}
              />
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>2. Borrower & Identity Details</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="business_name"
              label="Business Legal Name"
              required
              error={errors.business_name}
            >
              <input
                id="business_name"
                type="text"
                placeholder="Shree Ganesh Traders"
                disabled={isPending}
                className={INPUT_CLASS}
                aria-invalid={errors.business_name ? "true" : "false"}
                {...register("business_name")}
              />
            </FormField>

            <FormField
              id="applicant_name"
              label="Primary Applicant / Proprietor"
              required
              error={errors.applicant_name}
            >
              <input
                id="applicant_name"
                type="text"
                placeholder="Rohan Sharma"
                disabled={isPending}
                className={INPUT_CLASS}
                aria-invalid={errors.applicant_name ? "true" : "false"}
                {...register("applicant_name")}
              />
            </FormField>

            <FormField
              id="declared_pan"
              label="Declared PAN"
              hint="10 chars"
              error={errors.declared_pan}
            >
              <input
                id="declared_pan"
                type="text"
                maxLength={10}
                placeholder="ABCDE1234F"
                disabled={isPending}
                className={cn(INPUT_CLASS, "font-mono uppercase")}
                aria-invalid={errors.declared_pan ? "true" : "false"}
                {...register("declared_pan")}
              />
            </FormField>

            <FormField
              id="declared_gstin"
              label="Declared GSTIN"
              hint="Chars 3–12 must match PAN"
              error={errors.declared_gstin}
            >
              <input
                id="declared_gstin"
                type="text"
                maxLength={15}
                placeholder="27ABCDE1234F1Z5"
                disabled={isPending}
                className={cn(INPUT_CLASS, "font-mono uppercase")}
                aria-invalid={errors.declared_gstin || panGstinMismatch ? "true" : "false"}
                {...register("declared_gstin")}
              />
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>3. Loan Request & Declared Financials (INR Strings)</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="requested_amount"
              label="Requested Loan Amount (INR)"
              required
              hint={watchedAmount ? formatINR(watchedAmount) : undefined}
              error={errors.requested_amount}
            >
              <input
                id="requested_amount"
                type="text"
                inputMode="decimal"
                placeholder="1500000.00"
                disabled={isPending}
                className={cn(INPUT_CLASS, "font-mono tabular-nums")}
                aria-invalid={errors.requested_amount ? "true" : "false"}
                {...register("requested_amount")}
              />
            </FormField>

            <FormField
              id="requested_tenure_months"
              label="Requested Tenure (Months)"
              required
              error={errors.requested_tenure_months}
            >
              <input
                id="requested_tenure_months"
                type="text"
                inputMode="numeric"
                placeholder="24"
                disabled={isPending}
                className={cn(INPUT_CLASS, "font-mono tabular-nums")}
                aria-invalid={errors.requested_tenure_months ? "true" : "false"}
                {...register("requested_tenure_months")}
              />
            </FormField>

            <FormField
              id="requested_interest_rate_annual"
              label="Annual Interest Rate Ratio (Optional)"
              hint="0 < r < 1 (e.g. 0.165000 = 16.5%)"
              error={errors.requested_interest_rate_annual}
            >
              <input
                id="requested_interest_rate_annual"
                type="text"
                inputMode="decimal"
                placeholder="0.165000"
                disabled={isPending}
                className={cn(INPUT_CLASS, "font-mono tabular-nums")}
                aria-invalid={errors.requested_interest_rate_annual ? "true" : "false"}
                {...register("requested_interest_rate_annual")}
              />
            </FormField>

            <FormField
              id="declared_monthly_revenue"
              label="Declared Monthly Revenue (INR)"
              required
              hint={watchedRevenue ? formatINR(watchedRevenue) : undefined}
              error={errors.declared_monthly_revenue}
            >
              <input
                id="declared_monthly_revenue"
                type="text"
                inputMode="decimal"
                placeholder="500000.00"
                disabled={isPending}
                className={cn(INPUT_CLASS, "font-mono tabular-nums")}
                aria-invalid={errors.declared_monthly_revenue ? "true" : "false"}
                {...register("declared_monthly_revenue")}
              />
            </FormField>

            <FormField
              id="declared_annual_turnover"
              label="Declared Annual Turnover (Optional INR)"
              hint={watchedTurnover ? formatINR(watchedTurnover) : undefined}
              error={errors.declared_annual_turnover}
            >
              <input
                id="declared_annual_turnover"
                type="text"
                inputMode="decimal"
                placeholder="6000000.00"
                disabled={isPending}
                className={cn(INPUT_CLASS, "font-mono tabular-nums")}
                aria-invalid={errors.declared_annual_turnover ? "true" : "false"}
                {...register("declared_annual_turnover")}
              />
            </FormField>

            <FormField
              id="declared_existing_emi_total"
              label="Declared Existing Monthly EMIs (INR)"
              required
              hint={watchedEmi ? formatINR(watchedEmi) : undefined}
              error={errors.declared_existing_emi_total}
            >
              <input
                id="declared_existing_emi_total"
                type="text"
                inputMode="decimal"
                placeholder="25000.00"
                disabled={isPending}
                className={cn(INPUT_CLASS, "font-mono tabular-nums")}
                aria-invalid={errors.declared_existing_emi_total ? "true" : "false"}
                {...register("declared_existing_emi_total")}
              />
            </FormField>

            <div className="sm:col-span-2">
              <FormField
                id="loan_purpose"
                label="Loan Purpose (Optional)"
                error={errors.loan_purpose}
              >
                <input
                  id="loan_purpose"
                  type="text"
                  placeholder="Working capital inventory procurement"
                  disabled={isPending}
                  className={INPUT_CLASS}
                  aria-invalid={errors.loan_purpose ? "true" : "false"}
                  {...register("loan_purpose")}
                />
              </FormField>
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-wrap items-center justify-end gap-3">
          {mode === "edit" ? (
            <>
              <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isPending ? "Saving Draft..." : "Save Draft Changes"}</span>
              </Button>
            </>
          ) : (
            <>
              <Button
                type="submit"
                variant="outline"
                disabled={isPending}
                onClick={() => setSubmitTarget("draft")}
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save Draft Only</span>
              </Button>
              <Button
                type="submit"
                disabled={isPending}
                onClick={() => setSubmitTarget("upload")}
              >
                <span>
                  {isPending ? "Creating Draft..." : "Create & Proceed to Upload"}
                </span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Right Sticky Guardrail & Live Range Check Panel */}
      <aside className="space-y-4 lg:col-span-4">
        <div className="sticky top-5 space-y-4">
          {selectedPolicy ? (
            <PolicyGuardrailSummary policy={selectedPolicy} />
          ) : (
            <Card>
              <CardContent className="p-5 text-xs text-ink-muted">
                Select a policy profile to view product eligibility bounds and required documents.
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Pre-Submit Guardrails</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-ink-secondary">Ticket Size Range</span>
                {bounds.amountStatus === "ok" ? (
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Within Range
                  </span>
                ) : bounds.amountStatus === "out_of_range" ? (
                  <span className="inline-flex items-center gap-1 font-medium text-red-700">
                    <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    Out of Range
                  </span>
                ) : (
                  <span className="text-ink-muted">Enter amount</span>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-ink-secondary">Tenure Bounds</span>
                {bounds.tenureStatus === "ok" ? (
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Within Range
                  </span>
                ) : bounds.tenureStatus === "out_of_range" ? (
                  <span className="inline-flex items-center gap-1 font-medium text-red-700">
                    <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    Out of Range
                  </span>
                ) : (
                  <span className="text-ink-muted">Enter tenure</span>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-ink-secondary">PAN ↔ GSTIN Consistency</span>
                {panGstinMismatch ? (
                  <span className="inline-flex items-center gap-1 font-medium text-red-700">
                    <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    Mismatch
                  </span>
                ) : panClean && gstinClean ? (
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Matched
                  </span>
                ) : (
                  <span className="text-ink-muted">Optional</span>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </aside>
    </form>
  );
}
