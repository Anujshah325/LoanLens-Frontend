"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatINR } from "@/lib/format";
import { buildMonthlyCashflowSeries, type MonthlyCashflowPoint } from "@/lib/review-utils";
import type { MetricView } from "@/lib/types";

interface TooltipPayloadEntry {
  dataKey?: string;
  name?: string;
  color?: string;
  payload?: MonthlyCashflowPoint;
}

function CashflowTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const point = payload[0]?.payload;
  if (!point) {
    return null;
  }

  return (
    <div className="rounded-lg border border-border-subtle bg-surface p-3 text-xs shadow-md">
      <p className="mb-1.5 font-mono font-semibold text-ink-primary">{label}</p>
      <div className="space-y-1 font-mono tabular-nums">
        <div className="flex justify-between gap-4">
          <span className="text-blue-700">Operating Revenue</span>
          <span className="font-semibold text-ink-primary">{formatINR(point.operatingRaw)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-amber-700">Non-Operating</span>
          <span className="font-semibold text-ink-primary">
            {formatINR(point.nonOperatingRaw)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-600">Cash Deposits</span>
          <span className="font-semibold text-ink-primary">
            {formatINR(point.cashDepositsRaw)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-red-700">Unclassified</span>
          <span className="font-semibold text-ink-primary">
            {formatINR(point.unclassifiedRaw)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function CashflowChart({
  metrics,
  isLoading,
}: {
  metrics: MetricView[];
  isLoading?: boolean;
}) {
  const series = buildMonthlyCashflowSeries(metrics);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Monthly Credit Composition (INR)</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="h-64 animate-pulse rounded bg-muted-well" />
        ) : series.length === 0 ? (
          <div className="flex h-52 items-center justify-center rounded-md border border-dashed border-border-subtle bg-canvas text-xs text-ink-muted">
            No monthly bank credit series available — verify document manifest extraction status.
          </div>
        ) : (
          <div className="h-64 w-full" data-testid="cashflow-chart-container">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="period" tick={{ fontSize: 11, fill: "#475569" }} />
                <YAxis
                  tick={{ fontSize: 11, fill: "#475569" }}
                  tickFormatter={(v: number) =>
                    v >= 100000 ? `${(v / 100000).toFixed(1)}L` : String(v)
                  }
                />
                <Tooltip content={<CashflowTooltip />} />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar
                  dataKey="operatingNum"
                  name="Operating Revenue"
                  stackId="credits"
                  fill="#1D4ED8"
                />
                <Bar
                  dataKey="nonOperatingNum"
                  name="Non-Operating"
                  stackId="credits"
                  fill="#D97706"
                />
                <Bar
                  dataKey="cashDepositsNum"
                  name="Cash Deposits"
                  stackId="credits"
                  fill="#64748B"
                />
                <Bar
                  dataKey="unclassifiedNum"
                  name="Unclassified"
                  stackId="credits"
                  fill="#DC2626"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
