import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

test("Sky Morning Cloudy Craft: loads Demo Theme via Worker, inspects hotspot/CSS, switches to Export tab, and downloads valid ZIP", async ({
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

  const shotsDir = process.env.PW_SCREENSHOTS_DIR;
  if (shotsDir) {
    fs.mkdirSync(shotsDir, { recursive: true });
  }

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  // Verify hero & placeholder logo load cleanly
  await expect(
    page.getByRole("heading", { name: /Convert Windows cursors/i })
  ).toBeVisible();
  const logos = page.getByAltText("NekoCurX");
  await expect(logos.first()).toBeVisible();
  const naturalWidth = await logos
    .first()
    .evaluate((img: HTMLImageElement) => img.naturalWidth);
  expect(naturalWidth).toBeGreaterThan(0);

  if (shotsDir) {
    await page.screenshot({
      path: path.join(shotsDir, "desktop-empty.png"),
      fullPage: false,
    });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(150);
    const mobileEmptyOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    expect(mobileEmptyOverflow, "Horizontal overflow on mobile empty hero").toBeLessThanOrEqual(1);
    await page.screenshot({
      path: path.join(shotsDir, "mobile-empty.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(120);
  }

  // Load built-in binary Demo Theme via Worker
  await page.getByRole("button", { name: /Try Demo Theme/i }).click();
  await expect(page.getByText("Normal.cur").first()).toBeVisible();
  await expect(page.getByText("Busy.ani").first()).toBeVisible();

  // Verify Web Worker instantiated from static export
  expect(workerUrls.length).toBeGreaterThanOrEqual(1);

  // Desktop Inspect tab active by default
  const inspectTab = page.locator("#tab-inspect");
  const exportTab = page.locator("#tab-export");
  await expect(inspectTab).toHaveAttribute("aria-selected", "true");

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

  if (shotsDir) {
    await page.waitForTimeout(220);
    await page.screenshot({
      path: path.join(shotsDir, "desktop-inspect.png"),
      fullPage: false,
    });
  }

  // Switch to Export tab via keyboard ArrowRight to verify a11y navigation
  await inspectTab.focus();
  await page.keyboard.press("ArrowRight");
  await expect(exportTab).toHaveAttribute("aria-selected", "true");

  // Verify Pre-flight Check & Scaling Filter selector inside Export tab
  await expect(page.getByText("Pre-flight Check")).toBeVisible();
  const nearestBtn = page.getByRole("button", { name: /^Nearest$/i });
  await nearestBtn.click();
  await expect(nearestBtn).toHaveAttribute("aria-pressed", "true");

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
  expect(zipBytes[0]).toBe(0x50);
  expect(zipBytes[1]).toBe(0x4b);
  expect(zipBytes[2]).toBe(0x03);
  expect(zipBytes[3]).toBe(0x04);
  expect(zipBytes.byteLength).toBeGreaterThan(1000);

  await expect(page.getByText("Theme archive ready")).toBeVisible();

  if (shotsDir) {
    await page.waitForTimeout(200);
    await page.screenshot({
      path: path.join(shotsDir, "desktop-export.png"),
      fullPage: false,
    });
  }

  // Verify no horizontal overflow across responsive viewports
  for (const vp of [
    { width: 1440, height: 900 },
    { width: 1280, height: 720 },
    { width: 768, height: 1024 },
    { width: 375, height: 812 },
  ]) {
    await page.setViewportSize(vp);
    await page.waitForTimeout(120);
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    expect(overflow, `Horizontal overflow at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(1);
  }

  // Switch mobile switcher back to List and capture mobile screenshot
  await page.locator("#mobile-tab-list").click();
  await expect(page.locator("#mobile-tab-list")).toHaveAttribute(
    "aria-selected",
    "true"
  );
  if (shotsDir) {
    await page.waitForTimeout(150);
    await page.screenshot({
      path: path.join(shotsDir, "mobile-list.png"),
      fullPage: false,
    });
  }

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
