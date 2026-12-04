"use client";

import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  AlertTriangle,
  Check,
  FileSearch,
  FileText,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useMemo, useState } from "react";

import {
  TransactionFilters,
  type TransactionFilterState,
} from "@/components/review/transaction-filters";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError, formatApiErrorMessage } from "@/lib/errors";
import {
  formatBusinessDate,
  formatINR,
  formatRatioPercent,
} from "@/lib/format";
import { useTransactionsInfinite } from "@/lib/queries";
import {
  formatTxnCategoryLabel,
  OWNER_SELF_TRANSFER_CATEGORIES,
} from "@/lib/review-utils";
import { TxnCategory, TxnDirection, type TransactionView } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface TransactionLedgerProps {
  applicationId: string;
  analysisRunId?: string | null;
  activePage?: number | null;
  onSelectPage: (pageNumber: number) => void;
  onSelectManifest: () => void;
}

const DEFAULT_FILTER_STATE: TransactionFilterState = {
  preset: "all",
  category: null,
  direction: null,
  from: "",
  to: "",
};

const NARRATION_PREVIEW_CHARS = 95;
const columnHelper = createColumnHelper<TransactionView>();

function getCategoryBadgeClasses(category: TxnCategory): string {
  if (category === TxnCategory.OPERATING_REVENUE) {
    return "border-emerald-200 bg-emerald-50 text-emerald-800";
  }
  if (category === TxnCategory.UNCLASSIFIED) {
    return "border-amber-300 bg-amber-50 text-amber-900";
  }
  if (category === TxnCategory.BOUNCE_RETURN) {
    return "border-red-200 bg-red-50 text-red-800";
  }
  return "border-slate-200 bg-slate-100 text-slate-700";
}

function NarrationCell({
  txn,
  expanded,
  onToggleExpand,
}: {
  txn: TransactionView;
  expanded: boolean;
  onToggleExpand: (id: string) => void;
}) {
  const isLong = txn.narration.length > NARRATION_PREVIEW_CHARS;
  const shownText =
    isLong && !expanded
      ? `${txn.narration.slice(0, NARRATION_PREVIEW_CHARS)}...`
      : txn.narration;

  return (
    <div className="max-w-[290px] space-y-1">
      <div className="break-words text-xs text-ink-primary">
        <span>{shownText}</span>
        {isLong ? (
          <button
            type="button"
            onClick={() => onToggleExpand(txn.id)}
            className="ml-1.5 font-medium text-blue-700 hover:underline"
          >
            {expanded ? "Show less" : "Expand"}
          </button>
        ) : null}
      </div>

      {(txn.rule_tags && txn.rule_tags.length > 0) || txn.reference ? (
        <div className="flex flex-wrap items-center gap-1">
          {txn.reference ? (
            <span className="rounded border border-border-subtle bg-slate-50 px-1.5 py-0.2 font-mono text-[10px] text-ink-secondary">
              ref:{txn.reference}
            </span>
          ) : null}
          {txn.rule_tags.map((tag) => (
            <span
              key={tag}
              className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.2 font-mono text-[10px] text-slate-700"
            >
              {tag}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function TransactionLedger({
  applicationId,
  analysisRunId,
  activePage = null,
  onSelectPage,
  onSelectManifest,
}: TransactionLedgerProps) {
  const [filters, setFilters] = useState<TransactionFilterState>(DEFAULT_FILTER_STATE);
  const [expandedNarrations, setExpandedNarrations] = useState<Record<string, boolean>>({});

  const queryFilters = useMemo(
    () => ({
      runId: analysisRunId,
      category: filters.category,
      direction: filters.direction,
      from: filters.from || null,
      to: filters.to || null,
      limit: 50,
    }),
    [analysisRunId, filters.category, filters.direction, filters.from, filters.to],
  );

  const txnsQuery = useTransactionsInfinite(applicationId, queryFilters);

  const rows = useMemo(() => {
    const flattened = txnsQuery.data?.pages.flatMap((page) => page.items) ?? [];
    if (filters.preset === "owner_self" && !filters.category) {
      return flattened.filter((row) =>
        OWNER_SELF_TRANSFER_CATEGORIES.includes(row.category),
      );
    }
    return flattened;
  }, [filters.category, filters.preset, txnsQuery.data]);

  const unclassifiedCount = useMemo(
    () => rows.filter((r) => r.category === TxnCategory.UNCLASSIFIED).length,
    [rows],
  );
  const balanceFailCount = useMemo(
    () => rows.filter((r) => r.balance_check_ok === false).length,
    [rows],
  );

  const columns = useMemo(
    () => [
      columnHelper.accessor("txn_date", {
        header: "Date",
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="whitespace-nowrap font-mono text-xs tabular-nums text-ink-primary">
              <div>{formatBusinessDate(row.txn_date)}</div>
              {row.value_date && row.value_date !== row.txn_date ? (
                <div className="text-[10px] text-ink-muted">
                  val {formatBusinessDate(row.value_date)}
                </div>
              ) : null}
            </div>
          );
        },
      }),
      columnHelper.accessor("narration", {
        header: "Narration & Rule Tags",
        cell: (info) => {
          const txn = info.row.original;
          return (
            <NarrationCell
              txn={txn}
              expanded={Boolean(expandedNarrations[txn.id])}
              onToggleExpand={(id) =>
                setExpandedNarrations((prev) => ({ ...prev, [id]: !prev[id] }))
              }
            />
          );
        },
      }),
      columnHelper.accessor("category", {
        header: "Category",
        cell: (info) => {
          const txn = info.row.original;
          const confLabel = txn.confidence ? formatRatioPercent(txn.confidence, 0) : null;
          return (
            <div className="space-y-1">
              <span
                className={cn(
                  "inline-flex rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
                  getCategoryBadgeClasses(txn.category),
                )}
              >
                {formatTxnCategoryLabel(txn.category)}
              </span>
              <div
                className="flex items-center gap-1.5 font-mono text-[10px] text-ink-muted"
                title={confLabel ? `Classification confidence: ${confLabel}` : undefined}
              >
                <span>{txn.method}</span>
                {confLabel ? <span>· {confLabel}</span> : null}
              </div>
            </div>
          );
        },
      }),
      columnHelper.display({
        id: "debit",
        header: () => <div className="text-right">Debit (₹)</div>,
        cell: (info) => {
          const txn = info.row.original;
          const isDebit = txn.direction === TxnDirection.DEBIT;
          return (
            <div className="whitespace-nowrap text-right font-mono text-xs tabular-nums text-ink-primary">
              {isDebit ? formatINR(txn.amount) : "—"}
            </div>
          );
        },
      }),
      columnHelper.display({
        id: "credit",
        header: () => <div className="text-right">Credit (₹)</div>,
        cell: (info) => {
          const txn = info.row.original;
          const isCredit = txn.direction === TxnDirection.CREDIT;
          const isOperating = isCredit && txn.category === TxnCategory.OPERATING_REVENUE;
          return (
            <div
              className={cn(
                "whitespace-nowrap rounded px-1.5 py-0.5 text-right font-mono text-xs tabular-nums",
                isOperating
                  ? "bg-emerald-50 font-semibold text-emerald-800"
                  : "text-ink-primary",
              )}
            >
              {isCredit ? formatINR(txn.amount) : "—"}
            </div>
          );
        },
      }),
      columnHelper.accessor("balance", {
        header: () => <div className="text-right">Balance (₹)</div>,
        cell: (info) => {
          const txn = info.row.original;
          return (
            <div className="flex items-center justify-end gap-1.5 whitespace-nowrap font-mono text-xs tabular-nums">
              <span className="text-ink-primary">{formatINR(txn.balance)}</span>
              {txn.balance_check_ok === true ? (
                <Check
                  className="h-3.5 w-3.5 shrink-0 text-emerald-700"
                  aria-label="Running balance verified"
                />
              ) : txn.balance_check_ok === false ? (
                <span
                  role="status"
                  title="Running balance check failed on this row"
                  aria-label="Running balance check failed on this row"
                  className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-amber-900"
                >
                  <AlertTriangle className="h-3 w-3 shrink-0 text-amber-700" aria-hidden="true" />
                  <span>Check failed</span>
                </span>
              ) : (
                <span
                  title="Opening / N/A balance check"
                  className="font-sans text-[10px] text-ink-muted"
                >
                  Opening / N/A
                </span>
              )}
            </div>
          );
        },
      }),
      columnHelper.accessor("page_number", {
        header: "Ref",
        cell: (info) => {
          const pageNum = info.getValue();
          const isActive = activePage === pageNum;
          return (
            <button
              type="button"
              onClick={() => onSelectPage(pageNum)}
              title={`Inspect page ${pageNum}`}
              className={cn(
                "inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap transition-colors",
                isActive
                  ? "border-blue-700 bg-blue-700 text-white"
                  : "border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100",
              )}
            >
              <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>[p.{pageNum}]</span>
            </button>
          );
        },
      }),
    ],
    [activePage, expandedNarrations, onSelectPage],
  );

  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const hasFilters =
    filters.preset !== "all" ||
    filters.category !== null ||
    filters.direction !== null ||
    filters.from !== "" ||
    filters.to !== "";

  return (
    <div className="space-y-4">
      <TransactionFilters
        value={filters}
        onChange={setFilters}
        onReset={() => setFilters(DEFAULT_FILTER_STATE)}
      />

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Classified Bank Transactions ({rows.length} loaded)</CardTitle>
            <p className="text-xs text-ink-secondary">
              Extracted ledger entries ordered as parsed; click any{" "}
              <span className="font-mono">[p.N]</span> reference to inspect source text.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
            {unclassifiedCount > 0 ? (
              <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-amber-900">
                Unclassified: {unclassifiedCount}
              </span>
            ) : null}
            {balanceFailCount > 0 ? (
              <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-amber-900">
                Balance checks failed: {balanceFailCount}
              </span>
            ) : null}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {txnsQuery.isLoading ? (
            <div className="space-y-2 p-5">
              <div className="h-10 animate-pulse rounded bg-slate-100" />
              <div className="h-10 animate-pulse rounded bg-slate-100" />
              <div className="h-10 animate-pulse rounded bg-slate-100" />
            </div>
          ) : txnsQuery.isError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 p-5 text-xs text-red-900">
              <span>
                {txnsQuery.error instanceof ApiError
                  ? formatApiErrorMessage(txnsQuery.error)
                  : "Unable to load transactions for this analysis run."}
              </span>
              <Button variant="outline" size="sm" onClick={() => void txnsQuery.refetch()}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry</span>
              </Button>
            </div>
          ) : rows.length === 0 ? (
            <div className="space-y-3 px-5 py-10 text-center">
              <p className="text-sm font-medium text-ink-primary">
                {hasFilters
                  ? "No transactions match the selected filters."
                  : "No bank transactions extracted for this analysis run."}
              </p>
              <p className="text-xs text-ink-secondary">
                {hasFilters
                  ? "Try clearing category, direction, or date filters."
                  : "Check the Document Manifest if a bank statement is missing or extraction failed."}
              </p>
              <div className="flex justify-center gap-2">
                {hasFilters ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setFilters(DEFAULT_FILTER_STATE)}
                  >
                    Reset Filters
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" onClick={onSelectManifest}>
                    <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Inspect Document Manifest</span>
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    {table.getHeaderGroups().map((headerGroup) => (
                      <tr
                        key={headerGroup.id}
                        className="border-b border-border-subtle bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-ink-secondary"
                      >
                        {headerGroup.headers.map((header) => (
                          <th key={header.id} className="px-3 py-2.5">
                            {header.isPlaceholder
                              ? null
                              : flexRender(header.column.columnDef.header, header.getContext())}
                          </th>
                        ))}
                      </tr>
                    ))}
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {table.getRowModel().rows.map((row) => {
                      const txn = row.original;
                      const isAttentionRow =
                        txn.balance_check_ok === false ||
                        txn.category === TxnCategory.UNCLASSIFIED;
                      return (
                        <tr
                          key={row.id}
                          data-txn-id={txn.id}
                          className={cn(
                            "align-top transition-colors hover:bg-slate-50/70",
                            isAttentionRow && "bg-amber-50/35",
                          )}
                        >
                          {row.getVisibleCells().map((cell) => (
                            <td key={cell.id} className="px-3 py-2.5">
                              {flexRender(cell.column.columnDef.cell, cell.getContext())}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {txnsQuery.hasNextPage ? (
                <div className="flex justify-center border-t border-border-subtle bg-slate-50/50 px-4 py-3">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={txnsQuery.isFetchingNextPage}
                    onClick={() => void txnsQuery.fetchNextPage()}
                  >
                    {txnsQuery.isFetchingNextPage ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        <span>Loading more...</span>
                      </>
                    ) : (
                      <span>Load More Transactions</span>
                    )}
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
