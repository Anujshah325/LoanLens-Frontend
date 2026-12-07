import { expect, test, type Page } from "@playwright/test";

const MOCK_API_RESET_URL = "http://127.0.0.1:8011/__e2e/reset";
const PRELOADED_APP_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";

function attachRuntimeErrorGuards(
  page: Page,
  options: { allowedConsoleSubstrings?: readonly string[] } = {},
) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const allowed = options.allowedConsoleSubstrings ?? [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      if (!allowed.some((pattern) => text.includes(pattern))) {
        consoleErrors.push(text);
      }
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  return () => {
    expect(consoleErrors, "Unexpected browser console errors").toEqual([]);
    expect(pageErrors, "Uncaught browser page errors").toEqual([]);
  };
}

async function loginWithApiKey(page: Page, apiKey: string, expectedUrlPattern: RegExp) {
  await page.goto("/login");
  await expect(page.getByText(/Synthetic Evaluation Mode/i)).toBeVisible();

  await page.getByLabel(/Operator API Key/i).fill(apiKey);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page).toHaveURL(expectedUrlPattern);

  const storageSnapshot = await page.evaluate(() => ({
    localCount: window.localStorage.length,
    sessionCount: window.sessionStorage.length,
  }));
  expect(storageSnapshot.localCount).toBe(0);
  expect(storageSnapshot.sessionCount).toBe(0);
}

test.beforeEach(async ({ request }) => {
  const res = await request.post(MOCK_API_RESET_URL);
  expect(res.ok()).toBe(true);
});

test("Auth lifecycle: invalid key 401, protected deep-link redirect, open-redirect guard, and sign out", async ({
  page,
}) => {
  const assertNoRuntimeErrors = attachRuntimeErrorGuards(page, {
    allowedConsoleSubstrings: ["401 (Unauthorized)"],
  });

  // Protected route unauthenticated redirect preserves safe ?next=
  await page.goto("/queue");
  await expect(page).toHaveURL(/\/login\?next=%2Fqueue/);

  // Invalid API key shows explicit error without navigating
  await page.getByLabel(/Operator API Key/i).fill("ll_invalid_key");
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page.getByText(/Invalid or inactive API key/i)).toBeVisible();
  await expect(page).toHaveURL(/\/login/);

  // Valid underwriter key honors ?next=/queue
  await page.getByLabel(/Operator API Key/i).fill("ll_e2e_underwriter_key");
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page).toHaveURL(/\/queue$/);

  // Sign out clears HttpOnly cookie and guards workbench routes again
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/applications");
  await expect(page).toHaveURL(/\/login\?next=%2Fapplications/);

  // Unsafe external ?next= is sanitized back to default route
  await page.goto("/login?next=//evil.example/phish");
  await page.getByLabel(/Operator API Key/i).fill("ll_e2e_intake_key");
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page).toHaveURL(/\/applications$/);

  assertNoRuntimeErrors();
});

test("Policies Explorer: profile cards, full detail view, and 404 recovery", async ({ page }) => {
  const assertNoRuntimeErrors = attachRuntimeErrorGuards(page, {
    allowedConsoleSubstrings: ["404 (Not Found)"],
  });

  await loginWithApiKey(page, "ll_e2e_intake_key", /\/applications$/);

  await page.getByRole("link", { name: "Policy Profiles" }).click();
  await expect(page).toHaveURL(/\/policies$/);
  await expect(page.getByText("Working Capital Small")).toBeVisible();
  await expect(page.getByText("Term Loan Mid")).toBeVisible();

  await page.locator('a[href="/policies/term_loan_mid"]').click();
  await expect(page).toHaveURL(/\/policies\/term_loan_mid/);
  await expect(page.getByText("RULE_DSCR_MIN")).toBeVisible();

  await page.goto("/policies/non_existent_policy");
  await expect(page.getByText("Policy Profile Not Found")).toBeVisible();

  assertNoRuntimeErrors();
});

test("INTAKE lifecycle: create draft, inline PATCH edit, remove & upload PDF, submit, retry FAILED, and RBAC", async ({
  page,
}) => {
  const assertNoRuntimeErrors = attachRuntimeErrorGuards(page);

  await loginWithApiKey(page, "ll_e2e_intake_key", /\/applications$/);
  await expect(page.getByText("Deccan Auto Components")).toBeVisible();

  const sidebarNav = page.getByRole("navigation", { name: "Workspace sections" });
  await expect(sidebarNav.getByRole("link", { name: "Review Queue" })).toHaveCount(0);
  await expect(sidebarNav.getByRole("link", { name: "Team & Keys" })).toHaveCount(0);
  await expect(sidebarNav.getByRole("link", { name: "Audit Chain" })).toHaveCount(0);

  // Trigger Retry Analysis on preloaded FAILED application in Directory
  const retryButton = page.getByRole("button", { name: "Retry" });
  await expect(retryButton).toBeVisible();
  await retryButton.click();
  await expect(page.getByText("Vindhya Hardware")).toBeVisible();

  await sidebarNav.getByRole("link", { name: "New Application" }).click();
  await expect(page).toHaveURL(/\/applications\/new$/);

  await page.getByLabel(/External LOS Reference/i).fill("LOS-E2E-NEW-1");
  await page.getByLabel(/Business Legal Name/i).fill("Narmada Electricals Pvt Ltd");
  await page.getByLabel(/Primary Applicant \/ Proprietor/i).fill("Suresh Deshmukh");
  await page.getByLabel(/Requested Loan Amount \(INR\)/i).fill("1200000.00");
  await page.getByLabel(/Requested Tenure \(Months\)/i).fill("24");
  await page.getByLabel(/Declared Monthly Revenue \(INR\)/i).fill("600000.00");
  await page.getByLabel(/Declared Existing Monthly EMIs \(INR\)/i).fill("25000.00");

  // Save Draft Only -> inspect Detail -> inline Edit Draft (PATCH) -> proceed to /submit
  await page.getByRole("button", { name: "Save Draft Only" }).click();
  await expect(page).toHaveURL(/\/applications\/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa0/);

  await page.getByRole("button", { name: "Edit Draft" }).click();
  await page.getByLabel(/Business Legal Name/i).fill("Narmada Electricals & Controls Pvt Ltd");
  await page.getByRole("button", { name: "Save Draft Changes" }).click();
  await expect(page.getByText("Narmada Electricals & Controls Pvt Ltd")).toBeVisible();

  await page.getByRole("link", { name: /Documents & Upload/i }).click();
  await expect(page).toHaveURL(/\/applications\/.+\/submit$/);

  await page.getByRole("button", { name: /Open Submission v1/i }).click();
  const combinedInput = page.locator("#combined-pack-input");
  await combinedInput.setInputFiles({
    name: "wrong_pack.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n%Mock pack\n%%EOF"),
  });
  await expect(page.getByText("wrong_pack.pdf")).toBeVisible();

  // Remove draft file before uploading labelled BANK_STATEMENT
  await page.getByRole("button", { name: /Remove wrong_pack\.pdf/i }).click();
  await expect(page.getByText("wrong_pack.pdf")).toHaveCount(0);

  const labelledBankInput = page.locator("#upload-doc-BANK_STATEMENT");
  await labelledBankInput.setInputFiles({
    name: "narmada_bank.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n%Labelled bank\n%%EOF"),
  });
  await expect(page.getByText("narmada_bank.pdf")).toBeVisible();

  await page.getByRole("button", { name: /Complete & Submit for Analysis/i }).click();
  await expect(page).toHaveURL(/\/applications\/[^/]+$/);

  // Guard ADMIN route cleanly
  await page.goto("/admin/reviewers");
  await expect(page.getByText("Access Restricted")).toBeVisible();

  assertNoRuntimeErrors();
});

test("UNDERWRITER lifecycle: queue, historic run switch, Findings/Txns/Manifest/CrossDoc/Audit tabs, keyboard stepping, Decision & Global Audit", async ({
  page,
}) => {
  const assertNoRuntimeErrors = attachRuntimeErrorGuards(page);

  await loginWithApiKey(page, "ll_e2e_underwriter_key", /\/queue$/);
  await expect(page.getByText("API Ready")).toBeVisible();
  await expect(page.getByText(/Priority Order: Risk Tier/i)).toBeVisible();
  await expect(page.getByText("Deccan Auto Components")).toBeVisible();

  await page.getByRole("button", { name: /Review Case/i }).click();
  await expect(page).toHaveURL(new RegExp(`/applications/${PRELOADED_APP_ID}/review`), {
    timeout: 15_000,
  });
  await expect(page.getByText("Monthly Credit Composition (INR)")).toBeVisible();

  // Historic run selector (?runId=SUPERSEDED) + switch back to current
  await page.locator("#cockpit-run-selector").selectOption("cccccccc-cccc-4ccc-8ccc-ccccccccccc0");
  await expect(page.getByText(/You are viewing an older analysis \(/i)).toBeVisible();
  await page.getByRole("button", { name: "Switch to latest analysis" }).first().click();
  await expect(page.getByText(/You are viewing an older analysis \(/i)).toHaveCount(0);

  // Keyboard ArrowRight navigation across tabs -> Findings -> Transactions -> Cross-Doc & AI
  const overviewTab = page.getByRole("tab", { name: /Overview/i });
  await overviewTab.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: /Findings/i })).toHaveAttribute("aria-selected", "true");

  // Findings keyboard nav (j + Enter -> opens Page 14) + Page Viewer [ stepping -> [manifest] tab jump
  await expect(page.getByText("FND_XDOC_GST_VS_BANK")).toBeVisible();
  await page.keyboard.press("j");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Page 14" })).toBeVisible();
  await expect(page.getByText(/LLM Vision Transcription/i)).toBeVisible();

  await page.getByRole("button", { name: "Document list" }).click();
  await expect(page.getByRole("tab", { name: /Documents/i })).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByRole("tabpanel", { name: /Documents/ }).getByText("deccan_gstr3b.pdf"),
  ).toBeVisible();

  // Transactions tab + INR ledger + [p.7] jump
  await page.getByRole("tab", { name: /Transactions/i }).click();
  await expect(page.getByText("NEFT INWARD BHARAT GEARS LTD")).toBeVisible();
  await page.getByRole("button", { name: /^\[p\.7\]/i }).click();
  await expect(page.getByRole("heading", { name: "Page 7" })).toBeVisible();

  // Cross-Doc & AI tab verification
  await page.getByRole("tab", { name: /Cross-checks & AI/i }).click();
  await expect(page.getByText("2026-07")).toBeVisible();
  await expect(page.getByText("-₹4,50,000.00 (-37.5%)")).toBeVisible();
  await expect(page.getByText("1.12x")).toBeVisible();
  await expect(page.getByText("Below Min")).toBeVisible();
  await expect(page.getByText("45 days")).toBeVisible();
  await page.getByRole("button", { name: /^Page 14\b/i }).first().click();
  await expect(page.getByRole("heading", { name: "Page 14" })).toBeVisible();

  // Application Audit tab
  await page.getByRole("tab", { name: /^Audit/i }).click();
  await expect(page.getByText("APPLICATION_CREATED")).toBeVisible();

  // Decision Console (radios start neutral -> Approve -> Sanction -> Final Memo)
  await page.getByRole("button", { name: /^Decision$/i }).click();
  const approveRadio = page.getByRole("radio", { name: /Approve/i });
  const rejectRadio = page.getByRole("radio", { name: /Reject/i });
  await expect(approveRadio).not.toBeChecked();
  await expect(rejectRadio).not.toBeChecked();

  await approveRadio.check();
  await page
    .getByLabel(/^Comments$/i)
    .fill("Sanction approved subject to monthly GST reconciliation.");
  await page.getByRole("button", { name: "Record Final Decision" }).click();
  await page.getByRole("button", { name: "Confirm Decision" }).click();

  await expect(page.getByText("Referred for Sanction").first()).toBeVisible();
  await page.getByRole("tab", { name: /Credit Memo/i }).click();
  await expect(page.getByText(/Final Credit Memo/i)).toBeVisible();

  // Global Audit Console (/audit) range guard & intact chain check
  await page.getByRole("link", { name: "Audit Chain" }).click();
  await expect(page).toHaveURL(/\/audit$/);
  await page.getByLabel(/From Seq/i).fill("10");
  await page.getByLabel(/To Seq/i).fill("2");
  await page.getByRole("button", { name: "Verify Hash Chain" }).click();
  await expect(page.getByText(/from_seq must be less than or equal to to_seq\./i)).toBeVisible();

  await page.getByLabel(/From Seq/i).fill("1");
  await page.getByLabel(/To Seq/i).fill("24");
  await page.getByRole("button", { name: "Verify Hash Chain" }).click();
  await expect(page.getByText(/Chain.*Intact/i)).toBeVisible();

  assertNoRuntimeErrors();
});

test("ADMIN lifecycle: Skip Link, Ctrl+K Command Palette, Provision/Rotate/Deactivate & Last-Admin 409, plus SoD Block", async ({
  page,
}) => {
  const assertNoRuntimeErrors = attachRuntimeErrorGuards(page, {
    allowedConsoleSubstrings: ["409 (Conflict)"],
  });

  await loginWithApiKey(page, "ll_e2e_admin_key", /\/applications$/);

  await page.keyboard.press("Tab");
  const skipLink = page.getByRole("link", { name: "Skip to main content" });
  await expect(skipLink).toBeFocused();
  await skipLink.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();

  await page.keyboard.press("Control+k");
  const paletteInput = page.getByPlaceholder("Jump to LOS ref, business name, UUID, or page...");
  await expect(paletteInput).toBeVisible();
  await paletteInput.fill("LOS-E2E-101");
  await page.keyboard.press("Escape");

  await page.getByRole("link", { name: "Team & Keys" }).click();
  await expect(page).toHaveURL(/\/admin\/reviewers$/);

  // Provision Reviewer + OneTimeKeyModal
  await page.getByRole("button", { name: /Provision Reviewer/i }).click();
  await page.getByLabel(/Display Name/i).fill("Kavita Senior");
  await page.getByLabel(/Work Email/i).fill("kavita@loanlens.e2e");
  await page.getByRole("button", { name: "Create Reviewer" }).click();

  const keyInput = page.getByLabel("Generated one-time API key");
  await expect(keyInput).toHaveValue("ll_e2e_one_time_provisioned_secret");
  const doneBtn = page.getByRole("button", { name: "Done" });
  await expect(doneBtn).toBeDisabled();

  await page
    .getByRole("checkbox", {
      name: /I have copied and stored this key securely — it cannot be retrieved again/i,
    })
    .check();
  await expect(doneBtn).toBeEnabled();
  await doneBtn.click();
  await expect(keyInput).toHaveCount(0);

  // Rotate Key flow
  await page.getByRole("button", { name: "Rotate Key — Uday Underwriter" }).click();
  await expect(keyInput).toHaveValue("ll_e2e_rotated_one_time_secret_789");
  await page
    .getByRole("checkbox", {
      name: /I have copied and stored this key securely — it cannot be retrieved again/i,
    })
    .check();
  await doneBtn.click();
  await expect(keyInput).toHaveCount(0);

  // Last remaining active ADMIN deactivate guard (409 ERR_INVALID_STATE stays inside dialog)
  await page.getByRole("button", { name: "Deactivate — Arjun Admin" }).click();
  await page.getByRole("button", { name: "Confirm Deactivate" }).click();
  await expect(
    page.getByText(/Cannot deactivate the last remaining active ADMIN reviewer\./i),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();

  // Clean deactivation of non-last reviewer
  await page.getByRole("button", { name: "Deactivate — Uday Underwriter" }).click();
  await page.getByRole("button", { name: "Confirm Deactivate" }).click();
  await expect(page.getByRole("button", { name: "Deactivate — Uday Underwriter" })).toBeDisabled();

  // ADMIN SoD check on Review Cockpit
  await page.goto(`/applications/${PRELOADED_APP_ID}/review`);
  await expect(page.getByText(/Only underwriters can record decisions/i)).toBeVisible();

  assertNoRuntimeErrors();
});

test("Mobile responsive viewport (390x844): Review Cockpit opens slide-over Decision Dock cleanly", async ({
  page,
}) => {
  const assertNoRuntimeErrors = attachRuntimeErrorGuards(page);
  await page.setViewportSize({ width: 390, height: 844 });

  await loginWithApiKey(page, "ll_e2e_underwriter_key", /\/queue$/);
  await page.goto(`/applications/${PRELOADED_APP_ID}/review`);

  const dockButton = page.getByRole("button", { name: /Open decision/i });
  await expect(dockButton).toBeVisible();
  await dockButton.click();

  await expect(page.getByLabel(/Review dock drawer/i)).toBeVisible();
  await expect(page.getByRole("button", { name: "Record Final Decision" })).toBeVisible();

  assertNoRuntimeErrors();
});
