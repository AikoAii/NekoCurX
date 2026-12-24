import { expect, test } from "@playwright/test";
import fs from "node:fs";

test("loads Demo Theme via Worker, edits hotspot, previews CSS cursor, switches scaler, and exports valid ZIP", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const workerUrls: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  page.on("worker", (worker) => {
    workerUrls.push(worker.url());
  });

  await page.goto("/");

  // Verify hero & optimized logo load cleanly
  await expect(
    page.getByRole("heading", { name: /Convert Windows cursors/i })
  ).toBeVisible();
  const logo = page.getByAltText("NekoCurX");
  await expect(logo).toBeVisible();
  const naturalWidth = await logo.evaluate(
    (img: HTMLImageElement) => img.naturalWidth
  );
  expect(naturalWidth).toBeGreaterThan(0);

  // Load built-in binary Demo Theme (decoded off-thread in Worker when available)
  await page.getByRole("button", { name: /Try Demo Theme/i }).click();
  await expect(page.getByText("Normal.cur").first()).toBeVisible();
  await expect(page.getByText("Busy.ani").first()).toBeVisible();

  // Verify Web Worker was instantiated from static export _next assets
  expect(workerUrls.length).toBeGreaterThanOrEqual(1);

  // Verify Pre-flight report & Scaling Filter selector
  await expect(page.getByText("Pre-flight Check")).toBeVisible();
  const nearestBtn = page.getByRole("button", { name: /Nearest Crisp pixel-art/i });
  await nearestBtn.click();
  await expect(nearestBtn).toHaveAttribute("aria-pressed", "true");

  // Verify CSS Cursor Playground produces valid safe PNG data URL
  const playground = page.getByTestId("css-cursor-playground");
  await expect(playground).toBeVisible();
  const cursorCss = await playground.getAttribute("data-cursor-css");
  expect(cursorCss).toMatch(/^url\("data:image\/png;base64,/);

  // Edit hotspot via numeric stepper and confirm coordinate badge updates
  await page.getByRole("button", { name: /^Edit$/i }).click();
  await page.getByLabel("Hotspot X").fill("12");
  await page.getByLabel("Hotspot Y").fill("18");
  await expect(page.getByTestId("inspector-coords")).toContainText("hot (12, 18)");

  // Select Busy.ani and verify animation canvas & timeline
  await page.getByText("Busy.ani").first().click();
  await expect(page.getByText(/Frame\s+\d+[–-]\d+/i)).toBeVisible();
  const canvasCount = await page.locator("canvas").count();
  expect(canvasCount).toBeGreaterThanOrEqual(2);

  // Customize export metadata & download ZIP (encoded via Worker)
  const themeInput = page.locator("#nkx-theme-name");
  await themeInput.fill("NekoPlaywright");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Build & Download Theme/i }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("NekoPlaywright-Linux.zip");

  const filePath = await download.path();
  expect(filePath).toBeTruthy();
  const zipBytes = fs.readFileSync(filePath!);
  // ZIP local file header magic: PK\x03\x04
  expect(zipBytes[0]).toBe(0x50);
  expect(zipBytes[1]).toBe(0x4b);
  expect(zipBytes[2]).toBe(0x03);
  expect(zipBytes[3]).toBe(0x04);
  expect(zipBytes.byteLength).toBeGreaterThan(1000);

  await expect(page.getByText("Theme archive ready")).toBeVisible();
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
