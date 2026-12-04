"use client";

import { FilterX } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  CREDIT_TXN_CATEGORIES,
  DEBIT_TXN_CATEGORIES,
  formatTxnCategoryLabel,
} from "@/lib/review-utils";
import { TxnCategory, TxnDirection } from "@/lib/types";
import { cn } from "@/lib/utils";

export type LedgerPresetKey =
  | "all"
  | "unclassified"
  | "owner_self"
  | "emi"
  | "bounces";

export interface TransactionFilterState {
  preset: LedgerPresetKey;
  category: TxnCategory | null;
  direction: TxnDirection | null;
  from: string;
  to: string;
}

export interface TransactionFiltersProps {
  value: TransactionFilterState;
  onChange: (next: TransactionFilterState) => void;
  onReset: () => void;
}

const PRESET_CHIPS: Array<{ key: LedgerPresetKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "unclassified", label: "Unclassified Only" },
  { key: "owner_self", label: "Owner Capital / Self Transfers" },
  { key: "emi", label: "EMI Repayments" },
  { key: "bounces", label: "Bounces" },
];

export function TransactionFilters({
  value,
  onChange,
  onReset,
}: TransactionFiltersProps) {
  const hasFilters =
    value.preset !== "all" ||
    value.category !== null ||
    value.direction !== null ||
    value.from !== "" ||
    value.to !== "";

  function handlePresetClick(presetKey: LedgerPresetKey) {
    if (presetKey === "all") {
      onReset();
      return;
    }
    if (presetKey === "unclassified") {
      onChange({
        ...value,
        preset: "unclassified",
        category: TxnCategory.UNCLASSIFIED,
      });
      return;
    }
    if (presetKey === "owner_self") {
      onChange({
        ...value,
        preset: "owner_self",
        category: null,
      });
      return;
    }
    if (presetKey === "emi") {
      onChange({
        ...value,
        preset: "emi",
        category: TxnCategory.EMI_REPAYMENT,
      });
      return;
    }
    onChange({
      ...value,
      preset: "bounces",
      category: TxnCategory.BOUNCE_RETURN,
    });
  }

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        {/* Quick Preset Chips */}
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Transaction quick presets"
        >
          {PRESET_CHIPS.map((chip) => {
            const active = value.preset === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                aria-pressed={active}
                onClick={() => handlePresetClick(chip.key)}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                  active
                    ? "border-blue-700 bg-blue-700 text-white"
                    : "border-border-subtle bg-slate-50 text-ink-secondary hover:bg-slate-100 hover:text-ink-primary",
                )}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Multi-facet Dropdowns & Date Range */}
        <div className="grid gap-3 border-t border-border-subtle pt-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="ledger-category-select"
              className="mb-1 block text-[11px] font-medium text-ink-secondary"
            >
              Category
            </label>
            <select
              id="ledger-category-select"
              value={value.category ?? ""}
              onChange={(e) => {
                const raw = e.target.value;
                const nextCategory = raw ? (raw as TxnCategory) : null;
                let nextPreset: LedgerPresetKey = "all";
                if (nextCategory === TxnCategory.UNCLASSIFIED) {
                  nextPreset = "unclassified";
                } else if (nextCategory === TxnCategory.EMI_REPAYMENT) {
                  nextPreset = "emi";
                } else if (nextCategory === TxnCategory.BOUNCE_RETURN) {
                  nextPreset = "bounces";
                }
                onChange({
                  ...value,
                  preset: nextPreset,
                  category: nextCategory,
                });
              }}
              className="h-8 w-full rounded-md border border-border-subtle bg-surface px-2 text-xs text-ink-primary"
            >
              <option value="">All Categories</option>
              <optgroup label="Credits">
                {CREDIT_TXN_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {formatTxnCategoryLabel(cat)}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Debits">
                {DEBIT_TXN_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {formatTxnCategoryLabel(cat)}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Classification Attention">
                <option value={TxnCategory.UNCLASSIFIED}>
                  {formatTxnCategoryLabel(TxnCategory.UNCLASSIFIED)}
                </option>
              </optgroup>
            </select>
          </div>

          <div>
            <label
              htmlFor="ledger-direction-select"
              className="mb-1 block text-[11px] font-medium text-ink-secondary"
            >
              Direction
            </label>
            <select
              id="ledger-direction-select"
              value={value.direction ?? ""}
              onChange={(e) => {
                const raw = e.target.value;
                onChange({
                  ...value,
                  direction: raw ? (raw as TxnDirection) : null,
                });
              }}
              className="h-8 w-full rounded-md border border-border-subtle bg-surface px-2 text-xs text-ink-primary"
            >
              <option value="">All (Credit &amp; Debit)</option>
              <option value={TxnDirection.CREDIT}>CREDIT</option>
              <option value={TxnDirection.DEBIT}>DEBIT</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="ledger-from-date"
              className="mb-1 block text-[11px] font-medium text-ink-secondary"
            >
              From Date
            </label>
            <input
              id="ledger-from-date"
              type="date"
              value={value.from}
              onChange={(e) =>
                onChange({
                  ...value,
                  from: e.target.value,
                })
              }
              className="h-8 w-full rounded-md border border-border-subtle bg-surface px-2 font-mono text-xs text-ink-primary"
            />
          </div>

          <div>
            <label
              htmlFor="ledger-to-date"
              className="mb-1 block text-[11px] font-medium text-ink-secondary"
            >
              To Date
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="ledger-to-date"
                type="date"
                value={value.to}
                onChange={(e) =>
                  onChange({
                    ...value,
                    to: e.target.value,
                  })
                }
                className="h-8 w-full rounded-md border border-border-subtle bg-surface px-2 font-mono text-xs text-ink-primary"
              />
              {hasFilters ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onReset}
                  title="Reset transaction filters"
                  className="h-8 shrink-0 px-2"
                >
                  <FilterX className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="sr-only">Reset Filters</span>
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
