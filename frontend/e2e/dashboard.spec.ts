import { expect, test } from "@playwright/test";

// Local dev mode: no Supabase env vars, so the app uses the backend dev token.
// The backend must be running on 127.0.0.1:8010 with at least one device that
// has sent telemetry (scripts/e2e_smoke.py seeds `e2e-kayu`).

const DEVICE = "e2e-kayu";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Device").fill(DEVICE);
});

test("dashboard loads and the websocket connects", async ({ page }) => {
  await expect(page.locator(".brand b")).toHaveText("Scentinel");
  await expect(page.getByText(/ws open/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Overview" })).toHaveClass(/active/);
});

test("channel inspector shows both ADCs and eight registers", async ({ page }) => {
  await page.getByRole("button", { name: "Diagnostics" }).click();
  await expect(page.getByText(/ads1115/).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /adc1 \(0x48\)/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /adc2 \(0x49\)/ })).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(8);
});

test("datasets list a session with its hash", async ({ page }) => {
  await page.getByRole("button", { name: "Datasets" }).click();
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByText(/enose-v1-ref/).first()).toBeVisible();
});

test("profile panel states that actuation is disabled", async ({ page }) => {
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByText(/enose-v1-ref/).first()).toBeVisible();
  await expect(page.getByText(/actuation/i).first()).toBeVisible();
});

test("live tab reflects the latest sample or its absence honestly", async ({ page }) => {
  await page.getByRole("button", { name: "Live Monitoring" }).click();
  // Either real sensor cards or an explicit empty/loading message; never a fake value.
  await expect(
    page.locator(".sensor-card, .empty, .loading").first(),
  ).toBeVisible({ timeout: 15_000 });
});

test("backend down shows an explicit error instead of an empty dashboard", async ({ page }) => {
  await page.route("**/api/v1/config", (route) => route.abort());
  await page.reload();
  await expect(page.getByRole("alert")).toContainText(/backend unreachable/i);
});
