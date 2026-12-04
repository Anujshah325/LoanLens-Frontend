import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";

import { QueryProvider } from "@/components/providers/query-provider";

import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "LoanLens — MSME Credit Underwriting Workbench",
  description:
    "Lender-facing MSME underwriting workbench with deterministic financial engine metrics, evidence citations, and tamper-evident audit trails.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const isProductionMode = process.env.NEXT_PUBLIC_ENV_MODE === "production";

  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-canvas text-ink-primary antialiased">
        {!isProductionMode ? (
          <div
            role="status"
            className="no-print border-b border-amber-200 bg-amber-50 px-4 py-1 text-center text-xs font-medium text-amber-900"
          >
            Synthetic Evaluation Mode — Use synthetic M16 documents only. Do not upload real
            borrower PII.
          </div>
        ) : null}
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
