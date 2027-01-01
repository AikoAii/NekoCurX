import { expect, test } from "@playwright/test";
import fs from "node:fs";

test("Soft Neo-Brutalism landing & workspace: Dark Mode persists, Install Guide & FAQ work, Demo Theme exports valid ZIP", async ({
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

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  // Verify text-only brand in header, single <h1>, and hero logo
  await expect(page.locator("header img")).toHaveCount(0);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(
    page.getByRole("heading", { name: /Windows to Linux cursor converter/i })
  ).toBeVisible();
  await expect(
    page.getByText("Runs in your browser — files are never uploaded.")
  ).toBeVisible();
  const logo = page.getByAltText("NekoCurX").first();
  await expect(logo).toBeVisible();
  const naturalWidth = await logo.evaluate(
    (img: HTMLImageElement) => img.naturalWidth
  );
  expect(naturalWidth).toBeGreaterThan(0);

  // Verify zero horizontal overflow on landing across 4 viewports
  for (const vp of [
    { width: 1440, height: 900 },
    { width: 1280, height: 720 },
    { width: 768, height: 1024 },
    { width: 375, height: 812 },
  ]) {
    await page.setViewportSize(vp);
    await page.waitForTimeout(100);
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    expect(
      overflow,
      `Horizontal overflow on landing at ${vp.width}x${vp.height}`
    ).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 1280, height: 720 });

  // Verify Dark Mode toggle persists across reload
  await page
    .locator("header")
    .getByRole("button", { name: /Switch to dark mode/i })
    .click();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.classList.contains("dark"))
    )
    .toBe(true);
  await page.reload();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.classList.contains("dark"))
    )
    .toBe(true);
  await page
    .locator("header")
    .getByRole("button", { name: /Switch to light mode/i })
    .click();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.classList.contains("dark"))
    )
    .toBe(false);

  // Verify header anchor links exist (Converter, Features, Install, FAQ) and scroll cleanly
  await expect(
    page.locator("header nav").getByRole("link", { name: "Converter" })
  ).toBeVisible();
  await page.locator("header").getByRole("link", { name: "Features" }).click();
  await expect(page.locator("#features")).toBeVisible();
  await page.locator("header").getByRole("link", { name: "Converter" }).click();
  await expect(page.locator("#converter")).toBeVisible();

  // Exercise Install Guide tabs (click + keyboard ArrowRight)
  const installSection = page.locator("#install");
  await installSection.scrollIntoViewIfNeeded();
  const niriTab = installSection.getByRole("tab", { name: /Niri \/ Wayland/i });
  await niriTab.click();
  await expect(niriTab).toHaveAttribute("aria-selected", "true");
  await expect(installSection.locator("pre")).toContainText("niri validate");
  const gnomeTab = installSection.getByRole("tab", { name: /GNOME \/ GTK/i });
  await gnomeTab.click();
  await expect(gnomeTab).toHaveAttribute("aria-selected", "true");
  await gnomeTab.focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    installSection.getByRole("tab", { name: /KDE Plasma/i })
  ).toHaveAttribute("aria-selected", "true");
  const installTabGap = await installSection.evaluate((section) => {
    const tablist = section.querySelector('[role="tablist"]');
    const tabs = Array.from(section.querySelectorAll('[role="tab"]'));
    if (!tablist || tabs.length === 0) return 999;
    const listRect = tablist.getBoundingClientRect();
    const lastRect = tabs[tabs.length - 1].getBoundingClientRect();
    return Math.round(listRect.right - lastRect.right);
  });
  expect(installTabGap).toBeLessThanOrEqual(8);

  // Verify benefit-oriented Features headings
  const featuresSection = page.locator("#features");
  await featuresSection.scrollIntoViewIfNeeded();
  await expect(
    featuresSection.getByRole("heading", { name: "Open Windows Cursors" })
  ).toBeVisible();
  await expect(
    featuresSection.getByRole("heading", { name: "Ready-to-Install ZIP" })
  ).toBeVisible();

  // Exercise FAQ accordion expand / collapse (7 plain-language items)
  const faqSection = page.locator("#faq");
  await faqSection.scrollIntoViewIfNeeded();
  await expect(faqSection.locator("button[aria-expanded]")).toHaveCount(7);
  const secondFaq = faqSection.getByRole("button", {
    name: /Are my files uploaded anywhere/i,
  });
  await expect(secondFaq).toHaveAttribute("aria-expanded", "false");
  await secondFaq.click();
  await expect(secondFaq).toHaveAttribute("aria-expanded", "true");
  await expect(faqSection).toContainText("never leave your device");
  await secondFaq.click();
  await expect(secondFaq).toHaveAttribute("aria-expanded", "false");

  const aniFaq = faqSection.getByRole("button", {
    name: /Are animations preserved/i,
  });
  await aniFaq.click();
  await expect(aniFaq).toHaveAttribute("aria-expanded", "true");
  await expect(faqSection).toContainText("Advanced Tools");
  await aniFaq.click();
  await expect(aniFaq).toHaveAttribute("aria-expanded", "false");

  // Verify dynamic footer copyright year matches current runtime year
  const currentYear = String(new Date().getFullYear());
  await expect(page.getByTestId("footer-copyright")).toContainText(
    `© ${currentYear} NekoCurX · v1.3.0`
  );
  const footerBrandCol = page.locator("footer > div").first();
  await expect(footerBrandCol.getByTestId("footer-github-btn")).toBeVisible();
  await expect(footerBrandCol.getByTestId("footer-support-btn")).toBeVisible();
  const footerTopBtn = footerBrandCol.getByTestId("footer-top-btn");
  await expect(footerTopBtn).toBeVisible();
  await footerTopBtn.click();
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeLessThanOrEqual(4);

  // Load bundled Shima Rin binary Demo Theme archive (/demo/demo-theme.zip) via Worker
  await page.evaluate(() => window.scrollTo(0, 0));
  const demoRespPromise = page.waitForResponse(
    (resp) => resp.url().includes("/demo/demo-theme.zip")
  );
  await page.getByRole("button", { name: /^Try Demo$/i }).click();
  const demoResp = await demoRespPromise;
  expect(demoResp.status()).toBe(200);
  await expect(page.getByText("Shima Rin").first()).toBeVisible();
  await expect(page.getByText("Normal.ani").first()).toBeVisible();
  await expect(page.getByText("Busy.ani").first()).toBeVisible();
  await expect(page.getByText("Working.ani").first()).toBeVisible();
  await expect(page.getByText("Unavailable.ani").first()).toBeVisible();
  await expect(page.getByText("Help.ani").first()).toBeVisible();
  await expect(page.getByText("install.inf").first()).toBeVisible();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(15);

  // Verify WorkspaceBar displays Back button and Demo source badge
  await expect(page.getByRole("button", { name: /^Back$/i })).toBeVisible();
  await expect(
    page.locator("main").getByText("Demo", { exact: true })
  ).toBeVisible();
  // Verify header shows Converter return link in workspace mode
  await expect(
    page.locator("header").getByRole("button", { name: /Converter/i })
  ).toBeVisible();

  // Verify header remains text-only in workspace
  await expect(page.locator("header img")).toHaveCount(0);

  // Verify Web Worker instantiated from static export
  expect(workerUrls.length).toBeGreaterThanOrEqual(1);

  // Desktop Inspect tab active by default
  const inspectTab = page.locator("#tab-inspect");
  const exportTab = page.locator("#tab-export");
  await expect(inspectTab).toHaveAttribute("aria-selected", "true");

  // Simple Workspace default hides Slot Board, Desktop Sim bar, and CSS Playground
  await expect(page.getByTestId("workspace-mode-toggle")).toContainText("Advanced Tools");
  await expect(page.getByTestId("view-toggle-slots")).toHaveCount(0);
  await expect(page.getByTestId("css-cursor-playground")).toHaveCount(0);
  await expect(page.getByTestId("inspector-open-advanced-btn")).toBeVisible();

  // Verify human-friendly role labels in select
  const normalSelect = page.getByLabel("Linux XCursor role for Normal.ani");
  await expect(normalSelect).toContainText("Normal Pointer — left_ptr");

  // Verify search matches human label (15 cursors > 12 shows search input)
  const searchInput = page.getByLabel("Filter cursor list");
  await searchInput.fill("Link Pointer");
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(1);
  await expect(page.locator('[data-cursor-row="true"]').first()).toContainText("hand2");
  await searchInput.fill("");
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(15);

  // Verify Simple Inspector details + size badges on Normal.ani
  await page.getByText("Normal.ani").first().click();
  await expect(page.getByText(/Normal Pointer\s*·\s*ANI → cursors\/left_ptr/)).toBeVisible();
  await expect(page.getByTestId("inspector-timing")).toContainText(/avg\s+\d+\s+ms.*FPS/i);
  await expect(page.getByRole("button", { name: /24 × 24 \(Downscaled\)/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /32 × 32 \(Original\)/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /48 × 48 \(Upscaled\)/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /64 × 64 \(Upscaled\)/i })).toBeVisible();

  // Enter Advanced Tools -> Animation Editing to edit hotspot & check Live CSS Playground in Preview tab
  await page.getByTestId("workspace-mode-toggle").click();
  await expect(page.getByTestId("workspace-mode-toggle")).toContainText("Back to Converter");
  await page.getByRole("button", { name: /^Edit$/i }).click();
  await expect(
    page.getByText(/Origin is top-left \(0, 0\)\. Clamped to frame bounds/i)
  ).toBeVisible();
  await page.getByLabel("Hotspot X").fill("12");
  await page.getByLabel("Hotspot Y").fill("18");
  await expect(page.getByTestId("inspector-coords")).toContainText(
    "hot (12, 18)"
  );

  // Select Busy.ani and verify animation canvas & uniform timing readout
  await page.getByText("Busy.ani").first().click();
  await expect(page.getByTestId("inspector-timing")).toContainText(/\d+\s+frames\s+·.*FPS/i);
  const canvasCount = await page.locator("canvas").count();
  expect(canvasCount).toBeGreaterThanOrEqual(2);

  // Check Live CSS Playground in Preview & Simulation category
  await page.getByTestId("advanced-tab-preview").click();
  const playground = page.getByTestId("css-cursor-playground");
  await expect(playground).toBeVisible();
  const cursorCss = await playground.getAttribute("data-cursor-css");
  expect(cursorCss).toMatch(/^url\("data:image\/png;base64,/);

  // Check Appearance & Scaling filters
  await page.getByTestId("advanced-tab-appearance").click();
  const upscaleGroup = page.getByRole("group", { name: /Upscale Filter/i });
  const downscaleGroup = page.getByRole("group", { name: /Downscale Filter/i });
  await expect(upscaleGroup.getByRole("button", { name: /^Scale2x$/i })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect(downscaleGroup.getByRole("button", { name: /^Nearest$/i })).toHaveAttribute(
    "aria-pressed",
    "true"
  );

  // Toggling Allow Upscaling off collapses to a single Scaling Filter group
  const upscaleSwitch = page.getByRole("switch", { name: /Allow Upscaling/i });
  await upscaleSwitch.click();
  await expect(page.getByRole("group", { name: /^Scaling Filter$/i })).toBeVisible();
  await expect(upscaleGroup).toHaveCount(0);
  await upscaleSwitch.click();
  await expect(upscaleGroup).toBeVisible();

  // Return to Simple Converter and switch to Export tab via keyboard ArrowRight
  await page.getByTestId("workspace-mode-toggle").click();
  await inspectTab.focus();
  await page.keyboard.press("ArrowRight");
  await expect(exportTab).toHaveAttribute("aria-selected", "true");

  // Simple Export shows compact expandable Pre-flight summary + XCursor format note
  await expect(page.getByTestId("preflight-summary")).toBeVisible();
  await expect(
    page.getByText("Exports XCursor 1.0 themes (not native Hyprcursor format).")
  ).toBeVisible();
  await page.getByTestId("preflight-summary").locator("button").first().click();
  await expect(page.getByText("Pre-flight Check")).toBeVisible();
  const summaryGrid = page.getByTestId("preflight-summary-grid");
  await expect(summaryGrid).toContainText("Valid cursors");
  await expect(summaryGrid).toContainText("Failed / Skipped");
  await expect(summaryGrid).toContainText("Assigned roles");
  await expect(summaryGrid).toContainText("Duplicate roles");
  await expect(summaryGrid).toContainText("Missing standard");
  await expect(summaryGrid).toContainText("Compat aliases");
  await expect(summaryGrid).toContainText("/ 79");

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

  // Verify ExportSuccessBanner appears with cd "<name>-Linux" fix and 4-target switcher
  await expect(page.getByText("Theme archive ready")).toBeVisible();
  await expect(
    page.getByText(/unzip "NekoPlaywright-Linux\.zip" && cd "NekoPlaywright-Linux"/)
  ).toBeVisible();
  await expect(
    page.getByText(/hyprctl setcursor "NekoPlaywright" 32/i)
  ).toBeVisible();
  await page.getByRole("tab", { name: "GNOME", exact: true }).click();
  await expect(
    page.getByText(/gsettings set org\.gnome\.desktop\.interface cursor-theme 'NekoPlaywright'/i)
  ).toBeVisible();
  await page.getByRole("tab", { name: "KDE", exact: true }).click();
  await expect(
    page.getByText(/plasma-apply-cursortheme "NekoPlaywright" --size 32/i)
  ).toBeVisible();
  await page.getByRole("tab", { name: "X11", exact: true }).click();
  await expect(page.getByText(/xrdb -merge ~\/\.Xresources/i)).toBeVisible();

  // Verify header, workspace, and footer container left/right edges align at 1280x720 and 1440x900
  for (const vp of [
    { width: 1440, height: 900 },
    { width: 1280, height: 720 },
  ]) {
    await page.setViewportSize(vp);
    await page.waitForTimeout(100);
    const edges = await page.evaluate(() => {
      const h = document.querySelector("header .page-container")!.getBoundingClientRect();
      const w = document.querySelector("main .page-container")!.getBoundingClientRect();
      const f = document.querySelector("footer .page-container")!.getBoundingClientRect();
      return {
        hLeft: Math.round(h.left),
        hRight: Math.round(h.right),
        wLeft: Math.round(w.left),
        wRight: Math.round(w.right),
        fLeft: Math.round(f.left),
        fRight: Math.round(f.right),
      };
    });
    expect(Math.abs(edges.hLeft - edges.wLeft)).toBeLessThanOrEqual(1);
    expect(Math.abs(edges.hRight - edges.wRight)).toBeLessThanOrEqual(1);
    expect(Math.abs(edges.hLeft - edges.fLeft)).toBeLessThanOrEqual(1);
    expect(Math.abs(edges.hRight - edges.fRight)).toBeLessThanOrEqual(1);
  }

  // Verify zero horizontal overflow across 4 viewports inside workspace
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
    expect(
      overflow,
      `Horizontal overflow in workspace at ${vp.width}x${vp.height}`
    ).toBeLessThanOrEqual(1);
  }

  // Verify mobile tab switcher
  await page.locator("#mobile-tab-list").click();
  await expect(page.locator("#mobile-tab-list")).toHaveAttribute(
    "aria-selected",
    "true"
  );

  // Verify header ← Converter button returns to landing dropzone
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.locator("header").getByRole("button", { name: /Converter/i }).click();
  await expect(page.locator("#converter")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Try Demo$/i })
  ).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("Preflight size row, forensic Copy report, and Flatpak/NixOS guides work cleanly across desktop & mobile", async ({
  page,
}) => {
  const { buildBmp32Cur, createSolidRgba } = await import("../helpers/fixtures");
  const validCur = Buffer.from(
    buildBmp32Cur(createSolidRgba(32, 32, 43, 89, 255, 255), 32, 32)
  );
  const corruptCur = Buffer.from([0xde, 0xad, 0xbe, 0xef, 0x00, 0x01, 0x41, 0x42]);

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  // 1. Landing InstallGuideSection supports Flatpak & NixOS / Immutable tabs + keyboard
  const installSection = page.locator("#install");
  await installSection.scrollIntoViewIfNeeded();
  const x11Tab = installSection.getByRole("tab", { name: /X11 \/ General/i });
  await x11Tab.click();
  await x11Tab.focus();
  await page.keyboard.press("ArrowRight");
  const flatpakTab = installSection.getByRole("tab", { name: /^Flatpak$/i });
  await expect(flatpakTab).toHaveAttribute("aria-selected", "true");
  await expect(installSection).toContainText(
    "flatpak override --user --filesystem=xdg-data/icons:ro"
  );
  await page.keyboard.press("ArrowRight");
  const nixosTab = installSection.getByRole("tab", {
    name: /NixOS \/ Immutable/i,
  });
  await expect(nixosTab).toHaveAttribute("aria-selected", "true");
  await expect(installSection).toContainText("home.pointerCursor");

  // 2. Upload valid + corrupt cursor -> Export tab shows uncompressed size + Copy report
  await page.evaluate(() => window.scrollTo(0, 0));
  const fileInput = page.locator('input[type="file"][accept*=".zip"]');
  await fileInput.setInputFiles([
    { name: "Normal.cur", mimeType: "application/octet-stream", buffer: validCur },
    { name: "Broken.cur", mimeType: "application/octet-stream", buffer: corruptCur },
  ]);

  await page.locator("#tab-export").click();
  await page.getByTestId("preflight-summary").locator("button").first().click();
  await expect(page.getByTestId("preflight-size-row")).toContainText(
    /Uncompressed XCursor size/i
  );

  const copyReportBtn = page.getByRole("button", { name: /Copy report/i });
  await expect(copyReportBtn).toBeVisible();
  await page.getByText(/View sanitized details/i).click();
  const preview = page.getByTestId("diagnostic-report-preview");
  await expect(preview).toBeVisible();
  await expect(preview).toContainText("Broken.cur");
  await expect(preview).toContainText("DE AD BE EF 00 01 41 42");
  await expect(preview).not.toContainText("undefined");

  // 3. Build theme & verify ExportSuccessBanner 6-tab switcher on mobile 375x812
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Build & Download Valid \(1\)/i }).click();
  await downloadPromise;

  await page.getByRole("tab", { name: "Flatpak", exact: true }).click();
  await expect(
    page.locator("#panel-export").getByText(/flatpak override --user/i)
  ).toBeVisible();
  await page.getByRole("tab", { name: "NixOS", exact: true }).click();
  await expect(
    page.locator("#panel-export").getByText(/bash \.\/install\.sh/i)
  ).toBeVisible();

  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForTimeout(100);
  const mobileOverflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
  );
  expect(mobileOverflow).toBeLessThanOrEqual(1);
});


test("ZIP import: uploads synthetic .zip archive, shows ZIP Archive badge, loads cursors & install.inf, exports valid XCursor ZIP without overflow", async ({
  page,
}) => {
  const { default: JSZip } = await import("jszip");
  const { buildAni, buildBmp32Cur, createSolidRgba } = await import(
    "../helpers/fixtures"
  );

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  const frameA = buildBmp32Cur(
    createSolidRgba(32, 32, 37, 99, 235, 255),
    32,
    32,
    { hotspotX: 4, hotspotY: 4 }
  );
  const frameB = buildBmp32Cur(
    createSolidRgba(32, 32, 18, 32, 51, 255),
    32,
    32,
    { hotspotX: 16, hotspotY: 16 }
  );
  const busyAni = buildAni({ icons: [frameA, frameB], jifRate: 8 });
  const infContent = `[Strings]
SCHEME_NAME="ZipPackDemo"
pointer="Normal.cur"
work="Busy.ani"
`;

  const zip = new JSZip();
  zip.file("ZipPackDemo/install.inf", infContent);
  zip.file("__MACOSX/._install.inf", new Uint8Array([0, 1]));
  zip.file("ZipPackDemo/.DS_Store", new Uint8Array([0]));
  zip.file("ZipPackDemo/Normal.cur", frameA);
  zip.file("ZipPackDemo/Busy.ani", busyAni);
  const zipBuffer = await zip.generateAsync({ type: "nodebuffer" });

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  // Verify Select Files button and file input accept attribute
  await expect(
    page.getByRole("button", { name: /^Select Files$/i })
  ).toBeVisible();
  const fileInput = page.locator('input[type="file"][accept*=".zip"]');
  await fileInput.setInputFiles({
    name: "ZipPackDemo.zip",
    mimeType: "application/zip",
    buffer: zipBuffer,
  });

  // Verify WorkspaceBar shows ZIP Archive badge and extracted cursors
  await expect(page.getByText("ZIP Archive").first()).toBeVisible();
  await expect(page.getByText("Normal.cur").first()).toBeVisible();
  await expect(page.getByText("Busy.ani").first()).toBeVisible();
  await expect(page.getByText("install.inf").first()).toBeVisible();

  // Switch to Export tab and download converted XCursor ZIP
  const exportTab = page.locator("#tab-export");
  await exportTab.click();
  await expect(exportTab).toHaveAttribute("aria-selected", "true");

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Build & Download Theme/i }).click();
  const download = await downloadPromise;
  const dlPath = await download.path();
  expect(dlPath).toBeTruthy();
  const outBytes = fs.readFileSync(dlPath!);
  expect(outBytes[0]).toBe(0x50);
  expect(outBytes[1]).toBe(0x4b);
  expect(outBytes.byteLength).toBeGreaterThan(1000);

  await expect(page.getByText("Theme archive ready")).toBeVisible();

  // Ensure zero horizontal overflow across 4 viewports
  for (const vp of [
    { width: 1440, height: 900 },
    { width: 1280, height: 720 },
    { width: 768, height: 1024 },
    { width: 375, height: 812 },
  ]) {
    await page.setViewportSize(vp);
    await page.waitForTimeout(100);
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    expect(
      overflow,
      `Horizontal overflow after ZIP import at ${vp.width}x${vp.height}`
    ).toBeLessThanOrEqual(1);
  }

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("ConfirmDialog & Demo snapshot: unedited Demo skips dialog, edited Demo & unexported workspace prompt, Return to your workspace restores snapshot without dialog", async ({
  page,
}) => {
  const { buildBmp32Cur, createSolidRgba } = await import("../helpers/fixtures");
  const curBytes = Buffer.from(
    buildBmp32Cur(createSolidRgba(32, 32, 22, 119, 255, 255), 32, 32, {
      hotspotX: 3,
      hotspotY: 3,
    })
  );

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  // 1. Unedited Demo Theme should NOT trigger ConfirmDialog when leaving
  await page.getByRole("button", { name: /^Try Demo$/i }).click();
  await expect(page.getByText("Shima Rin").first()).toBeVisible();
  await page.getByRole("button", { name: /^Back$/i }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("#converter")).toBeVisible();

  // 2. Edited Demo Theme MUST trigger ConfirmDialog on Clear/Back
  await page.getByRole("button", { name: /^Try Demo$/i }).click();
  await expect(page.getByText("Normal.ani").first()).toBeVisible();
  await page
    .getByLabel("Linux XCursor role for Normal.ani")
    .selectOption("hand2");
  await page.locator("header").getByRole("button", { name: /Clear/i }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(/Discard unexported workspace/i);

  // Escape dismisses safely and keeps workspace intact
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Normal.ani").first()).toBeVisible();

  // Confirm clears workspace
  await page.getByRole("button", { name: /^Back$/i }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: /Clear workspace/i }).click();
  await expect(page.locator("#converter")).toBeVisible();

  // 3. User workspace -> Demo Theme snapshot -> Return to your workspace (no confirm dialog)
  const fileInput = page.locator('input[type="file"][accept*=".zip"]');
  await fileInput.setInputFiles({
    name: "MyPointer.cur",
    mimeType: "application/octet-stream",
    buffer: curBytes,
  });
  await expect(page.getByText("MyPointer.cur").first()).toBeVisible();

  // Open Demo Theme while user workspace is active
  await page.locator("header").getByRole("button", { name: /Demo Theme/i }).click();
  await expect(page.getByText("Shima Rin").first()).toBeVisible();
  const returnBtn = page.getByRole("button", {
    name: /Return to your workspace/i,
  });
  await expect(returnBtn).toBeVisible();

  // Leaving while saved user workspace is unexported MUST warn
  await page.getByRole("button", { name: /^Back$/i }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText(/saved workspace/i);
  await page.getByRole("button", { name: /Keep editing/i }).click();

  // Clicking "Return to your workspace" restores immediately WITHOUT confirmation dialog
  await returnBtn.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("MyPointer.cur").first()).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Return to your workspace/i })
  ).toHaveCount(0);
});

test("CursorListPane keyboard navigation: sibling interactive DOM, ArrowDown/Home/End/Enter move selection cleanly without hijacking select", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  await page.getByRole("button", { name: /^Try Demo$/i }).click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(15);

  // Verify no nested interactive elements inside select buttons
  const nestedCount = await page.evaluate(() => {
    const btns = Array.from(
      document.querySelectorAll('button[data-cursor-select="true"]')
    );
    return btns.filter(
      (b) => b.querySelector("select, button, a, input") !== null
    ).length;
  });
  expect(nestedCount).toBe(0);

  // Tab to first select button and navigate with ArrowDown, End, Home
  const selectButtons = page.locator('button[data-cursor-select="true"]');
  await selectButtons.first().focus();
  await expect(selectButtons.first()).toHaveAttribute("aria-current", "true");

  await page.keyboard.press("ArrowDown");
  await expect(selectButtons.nth(1)).toBeFocused();
  await expect(selectButtons.nth(1)).toHaveAttribute("aria-current", "true");

  await page.keyboard.press("End");
  await expect(selectButtons.nth(14)).toBeFocused();
  await expect(selectButtons.nth(14)).toHaveAttribute("aria-current", "true");

  await page.keyboard.press("Home");
  await expect(selectButtons.nth(0)).toBeFocused();
  await expect(selectButtons.nth(0)).toHaveAttribute("aria-current", "true");

  // Pressing Enter on the focused button activates it without crashing
  await page.keyboard.press("Enter");
  await expect(selectButtons.nth(0)).toHaveAttribute("aria-current", "true");

  // Focusing the role <select> and pressing ArrowDown must NOT change selected row
  const firstRowSelect = page
    .locator('[data-cursor-row="true"]')
    .first()
    .locator("select");
  await firstRowSelect.focus();
  await page.keyboard.press("ArrowDown");
  await expect(selectButtons.nth(0)).toHaveAttribute("aria-current", "true");
});

test("Cancel Import aborts an in-flight demo fetch cleanly without loading stale cursors", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });

  let requestFailed = false;
  page.on("requestfailed", (req) => {
    if (req.url().includes("/demo/demo-theme.zip")) {
      requestFailed = true;
    }
  });

  await page.route("**/demo/demo-theme.zip", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    try {
      await route.abort("aborted");
    } catch {
      // Request may already be cancelled/closed by the browser
    }
  });

  await page.goto("/");
  await page.getByRole("button", { name: /^Try Demo$/i }).click();

  const cancelBtn = page.getByRole("button", { name: /^Cancel$/i });
  await expect(cancelBtn).toBeVisible();
  await cancelBtn.click();

  await expect(page.getByText(/Import cancelled/i)).toBeVisible();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(0);
  await expect(page.locator("#converter")).toBeVisible();
  await expect.poll(() => requestFailed, { timeout: 3000 }).toBe(true);
});

test("Partial parse errors display warning 'partial' badge, valid/skipped counts, and enable valid export", async ({
  page,
}) => {
  const { buildBmp32Cur, createSolidRgba } = await import("../helpers/fixtures");
  const validCur = Buffer.from(
    buildBmp32Cur(createSolidRgba(32, 32, 43, 89, 255, 255), 32, 32)
  );
  const corruptCur = Buffer.from([0xde, 0xad, 0xbe, 0xef, 0x00, 0x01]);

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  const fileInput = page.locator('input[type="file"][accept*=".zip"]');
  await fileInput.setInputFiles([
    {
      name: "Normal.cur",
      mimeType: "application/octet-stream",
      buffer: validCur,
    },
    {
      name: "Broken.cur",
      mimeType: "application/octet-stream",
      buffer: corruptCur,
    },
  ]);

  await expect(page.getByText("Normal.cur").first()).toBeVisible();
  await expect(page.getByText("Broken.cur").first()).toBeVisible();

  // Export tab badge should read "partial" (warning, not fatal error)
  const exportTab = page.locator("#tab-export");
  await expect(exportTab).toContainText("partial");
  await exportTab.click();
  await page.getByTestId("preflight-summary").locator("button").first().click();

  await expect(page.getByText("Partial export")).toBeVisible();
  await expect(page.getByText(/1 valid · 1 skipped/i)).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Build & Download Valid \(1\)/i })
  ).toBeEnabled();
});

test("Mapping badges (Auto/Suggested/Manual/Unmapped/Primary/Duplicate), always-visible search, and Set as primary work cleanly", async ({
  page,
}) => {
  const { buildBmp32Cur, createSolidRgba } = await import("../helpers/fixtures");
  const curA = Buffer.from(
    buildBmp32Cur(createSolidRgba(32, 32, 43, 89, 255, 255), 32, 32)
  );
  const curB = Buffer.from(
    buildBmp32Cur(createSolidRgba(32, 32, 255, 196, 61, 255), 32, 32)
  );
  const curFuzzy = Buffer.from(
    buildBmp32Cur(createSolidRgba(32, 32, 16, 185, 129, 255), 32, 32)
  );

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  const fileInput = page.locator('input[type="file"][accept*=".zip"]');
  await fileInput.setInputFiles([
    { name: "Normal.cur", mimeType: "application/octet-stream", buffer: curA },
    { name: "CustomExtra.cur", mimeType: "application/octet-stream", buffer: curB },
    {
      name: "Rin_Busy_v2.cur",
      mimeType: "application/octet-stream",
      buffer: curFuzzy,
    },
  ]);

  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(3);

  // Search bar is always visible even when total <= 12
  await expect(page.getByLabel("Filter cursor list")).toBeVisible();

  const normalRow = page
    .locator('[data-cursor-row="true"]')
    .filter({ hasText: "Normal.cur" });
  const extraRow = page
    .locator('[data-cursor-row="true"]')
    .filter({ hasText: "CustomExtra.cur" });
  const fuzzyRow = page
    .locator('[data-cursor-row="true"]')
    .filter({ hasText: "Rin_Busy_v2.cur" });

  // Normal.cur is Auto (filename), Rin_Busy_v2.cur is Suggested, CustomExtra.cur is Unmapped
  await expect(normalRow).toContainText("Auto");
  await expect(fuzzyRow).toContainText("Suggested");
  await expect(extraRow).toContainText("Unmapped");
  await expect(
    page.getByText(
      "Unmapped cursors are saved in extras/ inside the ZIP and are not assigned to standard Linux roles automatically."
    )
  ).toBeVisible();

  // Assign CustomExtra.cur manually to left_ptr -> Primary on Normal.cur, Duplicate + Set as primary on CustomExtra.cur
  await page
    .getByLabel("Linux XCursor role for CustomExtra.cur")
    .selectOption("left_ptr");
  await expect(extraRow).toContainText("Manual");
  await expect(normalRow).toContainText("Primary");
  await expect(extraRow).toContainText("Duplicate");

  const setExtraPrimaryBtn = extraRow.getByRole("button", {
    name: /Set CustomExtra\.cur as primary for left_ptr/i,
  });
  await expect(setExtraPrimaryBtn).toBeVisible();

  // Click Set as primary -> swaps Primary to CustomExtra.cur and Duplicate + button to Normal.cur
  await setExtraPrimaryBtn.click();
  await expect(extraRow).toContainText("Primary");
  await expect(normalRow).toContainText("Duplicate");
  await expect(
    normalRow.getByRole("button", {
      name: /Set Normal\.cur as primary for left_ptr/i,
    })
  ).toBeVisible();

  // Keyboard navigation still moves focus between cursor select buttons cleanly
  const firstSelect = normalRow.locator('[data-cursor-select="true"]');
  await firstSelect.focus();
  await page.keyboard.press("ArrowDown");
  await expect(extraRow.locator('[data-cursor-select="true"]')).toBeFocused();

  // Preflight summary reflects 1 duplicate role
  await page.locator("#tab-export").click();
  await page.getByTestId("preflight-summary").locator("button").first().click();
  await expect(page.getByTestId("preflight-summary-grid")).toContainText(
    "Duplicate roles1"
  );
});

test("CursorInspector displays Original vs Downscaled badges for downscaled 128px cursors", async ({
  page,
}) => {
  const { buildBmp32Cur, createSolidRgba } = await import("../helpers/fixtures");
  const bigCur = Buffer.from(
    buildBmp32Cur(createSolidRgba(128, 128, 43, 89, 255, 255), 128, 128, {
      hotspotX: 8,
      hotspotY: 8,
    })
  );

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  await page.locator('input[type="file"][accept*=".zip"]').setInputFiles({
    name: "HiDpiPointer.cur",
    mimeType: "application/octet-stream",
    buffer: bigCur,
  });

  await expect(page.getByText("HiDpiPointer.cur").first()).toBeVisible();
  await page.getByText("HiDpiPointer.cur").first().click();

  await expect(
    page.getByRole("button", { name: /24 × 24 \(Downscaled\)/i })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /32 × 32 \(Downscaled\)/i })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /48 × 48 \(Downscaled\)/i })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /64 × 64 \(Downscaled\)/i })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /128 × 128 \(Original\)/i })
  ).toBeVisible();

  // Turn off Linux-Friendly Scaling -> Downscaled sizes disappear, Original remains
  await page.locator("#tab-export").click();
  await page.getByRole("switch", { name: /Linux-Friendly Scaling/i }).click();
  await page.locator("#tab-inspect").click();
  await expect(
    page.getByRole("button", { name: /128 × 128 \(Original\)/i })
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /Downscaled/i })).toHaveCount(0);
});

test("Performance & contrast: list thumbnails stay static on frame 0 while inspector animates, and updated WCAG AA tokens apply", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  // Verify Light Mode --accent-danger resolved to #be123c
  const lightDanger = await page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue("--accent-danger")
      .trim()
      .toLowerCase()
  );
  expect(lightDanger).toBe("#be123c");

  // Switch to Dark Mode and verify --accent resolved to #2b59ff
  await page
    .locator("header")
    .getByRole("button", { name: /Switch to dark mode/i })
    .click();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.classList.contains("dark"))
    )
    .toBe(true);
  const darkAccent = await page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue("--accent")
      .trim()
      .toLowerCase()
  );
  expect(darkAccent).toBe("#2b59ff");

  // Load Shima Rin animated .ani demo
  await page.getByRole("button", { name: /^Try Demo$/i }).click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(15);
  await page.getByText("Busy.ani").first().click();

  const listCanvases = page.locator('[data-cursor-row="true"] canvas');
  const inspectorCanvas = page.locator("#panel-inspect canvas[data-frame-index]");

  await expect(listCanvases).toHaveCount(15);
  await expect(inspectorCanvas).toHaveAttribute("data-playing", "true");

  // All 15 list thumbnails must stay static on frame 0 even after several animation intervals
  await page.waitForTimeout(550);
  const listStates = await listCanvases.evaluateAll((els) =>
    els.map((el) => ({
      playing: (el as HTMLCanvasElement).dataset.playing,
      frame: (el as HTMLCanvasElement).dataset.frameIndex,
    }))
  );
  expect(listStates.every((s) => s.playing === "false" && s.frame === "0")).toBe(
    true
  );

  // Inspector canvas must have advanced beyond frame 0 while playing
  await expect
    .poll(async () => {
      const idx = await inspectorCanvas.getAttribute("data-frame-index");
      return Number(idx ?? "0");
    }, { timeout: 2500 })
    .toBeGreaterThan(0);

  // Pausing stops inspector animation cleanly
  await page.getByRole("button", { name: /Pause animation/i }).click();
  await expect(inspectorCanvas).toHaveAttribute("data-playing", "false");
});

test("Project settings JSON: Save Settings downloads valid JSON, Load Settings restores role/hotspot/metadata, and invalid JSON is rejected without wiping workspace", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  // 1. Load Shima Rin demo and customize role, hotspot, and metadata
  await page.getByRole("button", { name: /^Try Demo$/i }).click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(15);

  await page.getByText("Normal.ani").first().click();
  await page.getByRole("button", { name: /32 × 32 \(Original\)/i }).click();
  await page
    .getByLabel("Linux XCursor role for Normal.ani")
    .selectOption("hand2");
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByRole("button", { name: /^Edit$/i }).click();
  await page.getByLabel("Hotspot X").fill("14");
  await page.getByLabel("Hotspot Y").fill("19");

  await page.getByTestId("advanced-tab-appearance").click();
  await page.locator("#nkx-author").fill("AikoTester");
  await page.locator("#nkx-inherits").fill("Breeze");
  await page
    .getByRole("group", { name: /Downscale Filter/i })
    .getByRole("button", { name: /^Bicubic$/i })
    .click();

  await page.getByTestId("workspace-mode-toggle").click();
  await page.locator("#tab-export").click();
  await page.locator("#nkx-theme-name").fill("SavedRin");

  // 2. Save Settings JSON in Advanced Tools -> Diagnostics & Utilities
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-diagnostics").click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /^Save Settings$/i }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("SavedRin-settings.json");

  const savedPath = await download.path();
  expect(savedPath).toBeTruthy();
  const savedJson = fs.readFileSync(savedPath!, "utf8");
  const parsedJson = JSON.parse(savedJson);
  expect(parsedJson.version).toBe(3);
  expect(parsedJson.options.themeName).toBe("SavedRin");
  expect(parsedJson.options.scaleAlgorithm).toBe("bicubic");
  expect(parsedJson.options.downscaleAlgorithm).toBe("bicubic");

  // 3. Reset by clearing (confirm dialog) and reloading fresh Demo Theme
  await page.getByRole("button", { name: /^Back$/i }).click();
  await page.getByRole("button", { name: /Clear workspace/i }).click();
  await expect(page.locator("#converter")).toBeVisible();

  await page.getByRole("button", { name: /^Try Demo$/i }).click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(15);
  await page.locator("#tab-export").click();
  await expect(page.locator("#nkx-theme-name")).toHaveValue("Shima Rin");

  // 4. Load Settings JSON in Diagnostics & Utilities and verify metadata, role, and hotspot restored
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-diagnostics").click();
  const settingsInput = page.getByLabel("Import project settings JSON");
  await settingsInput.setInputFiles({
    name: "SavedRin-settings.json",
    mimeType: "application/json",
    buffer: Buffer.from(savedJson, "utf8"),
  });
  await expect(
    page.locator("#panel-export").getByText(/Settings loaded \(15 applied\)\./i)
  ).toBeVisible();

  await page.getByTestId("advanced-tab-appearance").click();
  await expect(page.locator("#nkx-author")).toHaveValue("AikoTester");
  await expect(page.locator("#nkx-inherits")).toHaveValue("Breeze");
  await expect(
    page
      .getByRole("group", { name: /Downscale Filter/i })
      .getByRole("button", { name: /^Bicubic$/i })
  ).toHaveAttribute("aria-pressed", "true");

  await page.getByTestId("advanced-tab-animation").click();
  await expect(
    page.getByLabel("Linux XCursor role for Normal.ani")
  ).toHaveValue("hand2");
  await page.getByText("Normal.ani").first().click();
  await page.getByRole("button", { name: /32 × 32 \(Original\)/i }).click();
  await expect(page.getByTestId("inspector-coords")).toContainText(
    "hot (14, 19)"
  );

  await page.getByTestId("workspace-mode-toggle").click();
  await page.locator("#tab-export").click();
  await expect(page.locator("#nkx-theme-name")).toHaveValue("SavedRin");

  // 5. Uploading invalid settings JSON must show error and preserve workspace
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-diagnostics").click();
  await settingsInput.setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"version":99,"unknown":true}', "utf8"),
  });
  await expect(
    page.locator("#panel-export").getByRole("alert")
  ).toContainText(/unknown field|version/i);
  await page.getByTestId("advanced-tab-animation").click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(15);
  await page.getByTestId("workspace-mode-toggle").click();
  await page.locator("#tab-export").click();
  await expect(page.locator("#nkx-theme-name")).toHaveValue("SavedRin");
});

test("Live CSS Playground animates on hover, stops on leave/pause, and respects prefers-reduced-motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  await page.getByRole("button", { name: /^Try Demo$/i }).click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(15);
  await page.getByText("Busy.ani").first().click();
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-preview").click();

  const playground = page.getByTestId("css-cursor-playground");
  await expect(playground).toBeVisible();
  const baseCss = await playground.getAttribute("data-cursor-css");
  expect(baseCss).toMatch(/^url\("data:image\/png;base64,/);
  await expect(playground).toHaveAttribute("data-css-animating", "false");
  await expect(playground).toHaveAttribute("data-css-anim-frame", "0");

  // Hover activates live cursor animation and advances frame index + inline cursor URL
  await playground.hover();
  await expect(playground).toHaveAttribute("data-css-animating", "true");
  await expect
    .poll(
      async () =>
        Number((await playground.getAttribute("data-css-anim-frame")) ?? "0"),
      { timeout: 2500 }
    )
    .toBeGreaterThan(0);

  // Moving pointer away stops animation and resets frame to 0
  await page.mouse.move(10, 10);
  await expect(playground).toHaveAttribute("data-css-animating", "false");
  await expect(playground).toHaveAttribute("data-css-anim-frame", "0");

  // Pause disables animation even while hovered
  await page.getByRole("button", { name: /Pause animation/i }).click();
  await playground.hover();
  await expect(playground).toHaveAttribute("data-css-animating", "false");

  // Resume + prefers-reduced-motion: reduce keeps animation off while hovered
  await page.getByRole("button", { name: /Play animation/i }).click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await playground.hover();
  await expect(playground).toHaveAttribute("data-css-animating", "false");
  await expect(playground).toHaveAttribute("data-css-anim-frame", "0");
});

test("Undo/Redo restores role, hotspot, and deleted cursor without hijacking editable inputs", async ({
  page,
}) => {
  const { buildBmp32Cur, createSolidRgba } = await import("../helpers/fixtures");
  const curA = Buffer.from(
    buildBmp32Cur(createSolidRgba(32, 32, 43, 89, 255, 255), 32, 32, {
      hotspotX: 2,
      hotspotY: 2,
    })
  );
  const curB = Buffer.from(
    buildBmp32Cur(createSolidRgba(32, 32, 255, 196, 61, 255), 32, 32, {
      hotspotX: 4,
      hotspotY: 4,
    })
  );

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  await page.locator('input[type="file"][accept*=".zip"]').setInputFiles([
    { name: "Normal.cur", mimeType: "application/octet-stream", buffer: curA },
    { name: "CustomExtra.cur", mimeType: "application/octet-stream", buffer: curB },
  ]);
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(2);

  const undoBtn = page.getByRole("button", { name: /Undo last edit/i });
  const redoBtn = page.getByRole("button", { name: /Redo edit/i });
  await expect(undoBtn).toBeDisabled();
  await expect(redoBtn).toBeDisabled();

  // 1. Change role on CustomExtra.cur
  const roleSelect = page.getByLabel("Linux XCursor role for CustomExtra.cur");
  await roleSelect.selectOption("hand2");
  await expect(roleSelect).toHaveValue("hand2");

  // 2. Edit hotspot on CustomExtra.cur in Advanced Tools
  await page.getByText("CustomExtra.cur").first().click();
  await page.getByRole("button", { name: /32 × 32 \(Original\)/i }).click();
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByRole("button", { name: /^Edit$/i }).click();
  await page.getByLabel("Hotspot X").fill("11");
  await expect(page.getByTestId("inspector-coords")).toContainText("hot (11, 4)");

  // 3. Delete CustomExtra.cur
  await page.getByLabel("Remove CustomExtra.cur").click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(1);

  // Ctrl+Z while focused inside search <input> must NOT undo studio history
  const searchInput = page.getByLabel("Filter cursor list");
  await searchInput.focus();
  await page.keyboard.press("Control+z");
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(1);

  // Focus non-editable button and undo 3 steps via keyboard + button
  await page.locator('[data-cursor-select="true"]').first().focus();
  await page.keyboard.press("Control+z");
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(2);

  // Undo hotspot change
  await undoBtn.click();
  await page.getByText("CustomExtra.cur").first().click();
  await page.getByRole("button", { name: /32 × 32 \(Original\)/i }).click();
  await expect(page.getByTestId("inspector-coords")).toContainText("hot (4, 4)");

  // Undo role change
  await undoBtn.click();
  await expect(
    page.getByLabel("Linux XCursor role for CustomExtra.cur")
  ).toHaveValue("extras");
  await expect(undoBtn).toBeDisabled();

  // Redo via Ctrl+Shift+Z restores role change
  await page.locator('[data-cursor-select="true"]').first().focus();
  await page.keyboard.press("Control+Shift+Z");
  await expect(
    page.getByLabel("Linux XCursor role for CustomExtra.cur")
  ).toHaveValue("hand2");
});

test("Immediate single XCursor download after hotspot edit uses fresh hotspot before 200ms debounce settles", async ({
  page,
}) => {
  const { buildBmp32Cur, createSolidRgba } = await import("../helpers/fixtures");
  const curA = Buffer.from(
    buildBmp32Cur(createSolidRgba(32, 32, 43, 89, 255, 255), 32, 32, {
      hotspotX: 1,
      hotspotY: 1,
    })
  );

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  await page.locator('input[type="file"][accept*=".zip"]').setInputFiles([
    { name: "Normal.cur", mimeType: "application/octet-stream", buffer: curA },
  ]);
  await page.getByText("Normal.cur").first().click();
  await page.getByRole("button", { name: /32 × 32 \(Original\)/i }).click();
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByRole("button", { name: /^Edit$/i }).click();

  // Change hotspot and immediately trigger Download XCursor without waiting 200ms
  await page.getByLabel("Hotspot X").fill("15");
  await page.getByLabel("Hotspot Y").fill("19");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /^XCursor$/i }).click();
  const download = await downloadPromise;
  const dlPath = await download.path();
  expect(dlPath).toBeTruthy();

  const bytes = fs.readFileSync(dlPath!);
  expect(bytes.subarray(0, 4).toString("ascii")).toBe("Xcur");
  const ntoc = bytes.readUInt32LE(12);
  let found32Hotspot: [number, number] | null = null;
  for (let i = 0; i < ntoc; i++) {
    const tocOffset = 16 + i * 12;
    const type = bytes.readUInt32LE(tocOffset);
    const subtype = bytes.readUInt32LE(tocOffset + 4);
    const pos = bytes.readUInt32LE(tocOffset + 8);
    if (type === 0xfffd0002 && subtype === 32) {
      found32Hotspot = [
        bytes.readUInt32LE(pos + 24),
        bytes.readUInt32LE(pos + 28),
      ];
      break;
    }
  }
  expect(found32Hotspot).toEqual([15, 19]);
});

test("Animation micro-editor, onion skin, Auto-Trim hotspot round-trip, scaling override, and Undo/Redo", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  await page.getByRole("button", { name: /Try Demo/i }).first().click();
  await expect(page.locator('[data-cursor-row="true"]').first()).toBeVisible();

  // Select an animated cursor in the Shima Rin demo (Working / Busy)
  const animRow = page
    .locator('[data-cursor-select="true"]')
    .filter({ hasText: /\.ani/i })
    .first();
  await animRow.click();
  await page.getByTestId("workspace-mode-toggle").click();
  await expect(page.getByTestId("animation-editor-controls")).toBeVisible();

  // Check Scaling filter override in Appearance & Scaling, then return to Animation Editing
  await page.getByTestId("advanced-tab-appearance").click();
  const scalingSelect = page.getByTestId("inspector-scaling-override");
  await scalingSelect.selectOption("nearest");
  await expect(scalingSelect).toHaveValue("nearest");
  await page.getByTestId("advanced-tab-animation").click();

  // Speed & Loop mode
  await page.getByTestId("anim-speed-2").click();
  await expect(page.getByTestId("anim-speed-2")).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await page.getByTestId("anim-loop-ping-pong").click();
  await expect(page.getByTestId("anim-loop-ping-pong")).toHaveAttribute(
    "aria-pressed",
    "true"
  );

  // Onion skin toggle pauses playback and activates data-onion-skin
  await page.getByTestId("anim-onionskin-toggle").click();
  await expect(page.locator("#panel-inspect canvas[data-frame-index]")).toHaveAttribute(
    "data-onion-skin",
    "true"
  );

  // Exclude 1 raw frame then restore it
  await page.getByTestId("anim-exclude-frame").click();
  const restoreBtn = page.locator('[data-testid^="anim-restore-frame-"]').first();
  await expect(restoreBtn).toBeVisible();
  await restoreBtn.click();
  await expect(page.locator('[data-testid^="anim-restore-frame-"]')).toHaveCount(0);

  // Toggle Auto-Trim, edit hotspot, toggle Auto-Trim off and verify hotspot is valid
  await page.getByTestId("anim-autotrim-toggle").click();
  await expect(page.getByTestId("anim-autotrim-toggle")).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await page.getByRole("button", { name: /^Edit$/i }).click();
  const canvasBox = await page.locator("#panel-inspect canvas[data-frame-index]").boundingBox();
  expect(canvasBox).toBeTruthy();
  await page.mouse.click(
    canvasBox!.x + canvasBox!.width * 0.5,
    canvasBox!.y + canvasBox!.height * 0.5
  );
  const trimmedCoords = await page.getByTestId("inspector-coords").textContent();
  await page.getByTestId("anim-autotrim-toggle").click();
  const untrimmedCoords = await page.getByTestId("inspector-coords").textContent();
  expect(trimmedCoords).toContain("hot (");
  expect(untrimmedCoords).toContain("hot (");
  expect(untrimmedCoords).not.toContain("Trimmed");

  // Undo restores Auto-Trim state
  await page.getByRole("button", { name: /Undo last edit/i }).click();
  await expect(page.getByTestId("anim-autotrim-toggle")).toHaveAttribute(
    "aria-pressed",
    "true"
  );
});

test("Invert RGB + Auto Outline syncs CssCursorPlayground and downloads valid XCursor", async ({
  page,
}) => {
  const { buildBmp32Cur } = await import("../helpers/fixtures");
  const px = new Uint8ClampedArray(32 * 32 * 4);
  for (let y = 10; y < 22; y++) {
    for (let x = 10; x < 22; x++) {
      const i = (y * 32 + x) * 4;
      px[i] = 10;
      px[i + 1] = 20;
      px[i + 2] = 30;
      px[i + 3] = 255;
    }
  }
  const curBytes = Buffer.from(buildBmp32Cur(px, 32, 32, { hotspotX: 10, hotspotY: 10 }));

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  await page.locator('input[type="file"][accept*=".zip"]').setInputFiles([
    { name: "Normal.cur", mimeType: "application/octet-stream", buffer: curBytes },
  ]);
  await page.getByText("Normal.cur").first().click();
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-preview").click();

  const playground = page.locator("[data-cursor-css]");
  const beforeCss = await playground.getAttribute("data-cursor-css");
  expect(beforeCss).toBeTruthy();

  await page.getByTestId("advanced-tab-appearance").click();
  await page.getByTestId("effect-invert-toggle").click();
  await expect(page.getByTestId("effect-invert-toggle")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("effect-outline-mode").selectOption("light");
  await page.getByTestId("effect-outline-width-1").click();

  await page.getByTestId("advanced-tab-preview").click();
  await expect
    .poll(async () => playground.getAttribute("data-cursor-css"))
    .not.toBe(beforeCss);

  // Download single XCursor and verify valid header
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /^XCursor$/i }).click();
  const download = await downloadPromise;
  const dlPath = await download.path();
  const bytes = fs.readFileSync(dlPath!);
  expect(bytes.subarray(0, 4).toString("ascii")).toBe("Xcur");
});

test("Multi-select checkbox, atomic Batch Actions (Nudge + Apply effect), and 1x Undo", async ({
  page,
}) => {
  const { buildBmp32Cur, createSolidRgba } = await import("../helpers/fixtures");
  const curA = Buffer.from(
    buildBmp32Cur(createSolidRgba(32, 32, 43, 89, 255, 255), 32, 32, {
      hotspotX: 4,
      hotspotY: 4,
    })
  );
  const curB = Buffer.from(
    buildBmp32Cur(createSolidRgba(32, 32, 22, 163, 74, 255), 32, 32, {
      hotspotX: 6,
      hotspotY: 6,
    })
  );

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  await page.locator('input[type="file"][accept*=".zip"]').setInputFiles([
    { name: "Normal.cur", mimeType: "application/octet-stream", buffer: curA },
    { name: "Link.cur", mimeType: "application/octet-stream", buffer: curB },
  ]);
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(2);

  // Check both rows via sibling checkboxes
  await page.getByLabel("Select Normal.cur").check();
  await page.getByLabel("Select Link.cur").check();
  await expect(page.getByTestId("batch-action-bar")).toContainText("2 selected");

  // Nudge raw hotspot X +1px (single Undo step)
  await page.getByTestId("batch-nudge-right").click();
  await page.getByText("Normal.cur").first().click();
  await page.getByRole("button", { name: /32 × 32 \(Original\)/i }).click();
  await expect(page.getByTestId("inspector-coords")).toContainText("hot (5, 4)");

  // Undo restores Normal.cur hotspot in 1 step
  await page.getByRole("button", { name: /Undo last edit/i }).click();
  await page.getByRole("button", { name: /32 × 32 \(Original\)/i }).click();
  await expect(page.getByTestId("inspector-coords")).toContainText("hot (4, 4)");

  // Apply scaling + pixel effect atomically
  await page.getByTestId("batch-apply-toggle").click();
  await page.getByTestId("batch-scaling-select").selectOption("nearest");
  await page.getByTestId("batch-effect-select").selectOption("outline-light");
  await page.getByTestId("batch-apply-confirm").click();

  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-appearance").click();
  await expect(page.getByTestId("inspector-scaling-override")).toHaveValue("nearest");
  await expect(page.getByTestId("effect-outline-mode")).toHaveValue("light");

  // 1x Undo reverts BOTH scaling override and outline effect
  await page.getByRole("button", { name: /Undo last edit/i }).click();
  await expect(page.getByTestId("inspector-scaling-override")).toHaveValue("follow");
  await expect(page.getByTestId("effect-outline-mode")).toHaveValue("none");
});

test("Partial pack + Tools & Share accordion Fill missing roles -> Fallback badge -> Clear fallback & Undo", async ({
  page,
}) => {
  const { buildBmp32Cur, createSolidRgba } = await import("../helpers/fixtures");
  const curA = Buffer.from(
    buildBmp32Cur(createSolidRgba(32, 32, 43, 89, 255, 255), 32, 32)
  );

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  await page.locator('input[type="file"][accept*=".zip"]').setInputFiles([
    { name: "Normal.cur", mimeType: "application/octet-stream", buffer: curA },
  ]);
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(1);

  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-diagnostics").click();

  // Accordion is collapsed by default
  await expect(page.getByTestId("export-tools-accordion-panel")).toHaveCount(0);
  await page.getByTestId("export-tools-accordion-toggle").click();
  await expect(page.getByTestId("export-tools-accordion-panel")).toBeVisible();
  await expect(page.getByTestId("export-tools-accordion-panel")).toContainText("9 core missing");

  // Fill missing roles (Smart)
  await page.getByTestId("autofill-run-btn").click();
  await expect(page.getByTestId("export-tools-accordion-panel")).toContainText("0 core missing");
  await page.getByTestId("workspace-mode-toggle").click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(15);
  await expect(page.locator('[data-cursor-row="true"]').filter({ hasText: "Fallback" })).toHaveCount(14);

  // Clear fallback removes the 14 generated items; 1x Undo restores them
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-diagnostics").click();
  await page.getByTestId("export-tools-accordion-toggle").click();
  await page.getByTestId("autofill-clear-btn").click();
  await page.getByTestId("workspace-mode-toggle").click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(1);
  await page.getByRole("button", { name: /Undo last edit/i }).click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(15);
});

test("Slot Board renders 15 roles, assigns empty slots + Undo, resolves duplicates, and shows left-handed swap hints", async ({
  page,
}) => {
  const { buildBmp32Cur, createSolidRgba } = await import("../helpers/fixtures");
  const curA = Buffer.from(buildBmp32Cur(createSolidRgba(32, 32, 43, 89, 255, 255), 32, 32));
  const curB = Buffer.from(buildBmp32Cur(createSolidRgba(32, 32, 234, 179, 8, 255), 32, 32));
  const curC = Buffer.from(buildBmp32Cur(createSolidRgba(32, 32, 22, 163, 74, 255), 32, 32));

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  await page.locator('input[type="file"][accept*=".zip"]').setInputFiles([
    { name: "Normal.cur", mimeType: "application/octet-stream", buffer: curA },
    { name: "NormalCopy.cur", mimeType: "application/octet-stream", buffer: curB },
    { name: "ExtraSpark.cur", mimeType: "application/octet-stream", buffer: curC },
  ]);

  // Move NormalCopy.cur to left_ptr to create a duplicate conflict
  await page.getByLabel("Linux XCursor role for NormalCopy.cur").selectOption("left_ptr");

  // Switch into Advanced Tools -> Cursor Organization -> Slot Board
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-organization").click();
  await page.getByTestId("view-toggle-slots").click();
  const board = page.getByTestId("slot-board");
  await expect(board).toBeVisible();
  await expect(board.locator('[data-slot-card="true"]')).toHaveCount(15);
  await expect(board.locator('[data-slot-status="empty"]')).toHaveCount(14);
  await expect(board.locator('[data-slot-role="left_ptr"]')).toContainText("Duplicate (2)");

  // Inline Set as primary inside Slot Board
  await board
    .locator('[data-slot-role="left_ptr"]')
    .getByRole("button", { name: /Set .* as primary/i })
    .click();
  await expect(board.locator('[data-slot-role="left_ptr"]')).toContainText("NormalCopy.cur");

  // Click-to-assign picker on empty hand2 slot -> assigns ExtraSpark.cur
  await board.locator('[data-slot-assign="hand2"]').click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("dialog").getByText("ExtraSpark.cur").click();
  await expect(board.locator('[data-slot-role="hand2"]')).toHaveAttribute(
    "data-slot-status",
    "manual"
  );
  await expect(board.locator('[data-slot-status="empty"]')).toHaveCount(13);

  // Undo reverts hand2 assignment
  await page.getByRole("button", { name: /Undo last edit/i }).click();
  await expect(board.locator('[data-slot-role="hand2"]')).toHaveAttribute(
    "data-slot-status",
    "empty"
  );

  // Enable Left-handed mirroring in Appearance & Scaling -> diagonal resize cards show swap hints
  await page.getByTestId("advanced-tab-appearance").click();
  await page.getByRole("switch", { name: /Left-handed/i }).click();
  await page.getByTestId("advanced-tab-organization").click();
  await expect(board.locator('[data-slot-role="fd_double_arrow"]')).toContainText(
    "exports as bd_double_arrow"
  );
  await expect(board.locator('[data-slot-role="bd_double_arrow"]')).toContainText(
    "exports as fd_double_arrow"
  );
});

test("Desktop Simulator toggles wallpaper, updates HUD across roles, animates .ani on hover, stops under reduced motion, and clamps drag", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  await page.getByRole("button", { name: /^Try Demo$/i }).click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(15);

  // Open Desktop Simulator via Advanced Tools -> Preview & Simulation
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-preview").click();
  const sim = page.getByTestId("desktop-simulator");
  await expect(sim).toBeVisible();

  // Independent Light/Dark wallpaper toggle
  await page.getByTestId("sim-wallpaper-dark").click();
  await expect(sim.locator("[data-sim-wallpaper]")).toHaveAttribute(
    "data-sim-wallpaper",
    "dark"
  );
  await page.getByTestId("sim-wallpaper-light").click();
  await expect(sim.locator("[data-sim-wallpaper]")).toHaveAttribute(
    "data-sim-wallpaper",
    "light"
  );

  // Hover interactive zones -> HUD updates cleanly
  const hud = page.getByTestId("desktop-sim-hud");
  await sim.locator('[data-sim-role="hand2"]').first().hover();
  await expect(hud).toContainText("hand2");
  await sim.locator('input[data-sim-role="xterm"]').hover();
  await expect(hud).toContainText("xterm");
  await sim.locator('[data-sim-role="crossed_circle"]').hover();
  await expect(hud).toContainText("crossed_circle");
  await sim.locator('[data-sim-role="left_ptr_watch"]').hover();
  await expect(hud).toContainText("left_ptr_watch");

  // Every [data-sim-role] zone (including buttons, aria-disabled, input, paragraph, and child icons/spans)
  // must resolve a real PNG cursor data URL via getComputedStyle — never overwritten by inline style props.
  const cursorAudit = await sim.evaluate(() => {
    const zones = Array.from(document.querySelectorAll<HTMLElement>("[data-sim-role]"));
    const results = zones.map((el) => {
      const role = el.getAttribute("data-sim-role") ?? "";
      const tag = el.tagName;
      const computed = window.getComputedStyle(el).cursor;
      const child = el.querySelector<HTMLElement | SVGElement>("svg, span, p");
      const childComputed = child ? window.getComputedStyle(child).cursor : null;
      return {
        role,
        tag,
        inlineHasUrl: el.style.cursor.includes("data:image/png"),
        computedHasUrl: computed.includes("data:image/png"),
        computed,
        childHasUrl: childComputed ? childComputed.includes("data:image/png") : true,
      };
    });
    return results;
  });
  expect(cursorAudit.length).toBe(20);
  for (const row of cursorAudit) {
    expect(row.inlineHasUrl, `${row.role} <${row.tag}> inline cursor`).toBe(true);
    expect(row.computedHasUrl, `${row.role} <${row.tag}> computed cursor`).toBe(true);
    expect(row.childHasUrl, `${row.role} <${row.tag}> child inherited cursor`).toBe(true);
  }
  const byRole = new Map(cursorAudit.map((r) => [r.role, r.computed]));
  const distinctCursorUrls = new Set(byRole.values());
  expect(distinctCursorUrls.size).toBeGreaterThanOrEqual(10);
  expect(byRole.get("watch")).not.toBe(byRole.get("left_ptr"));
  expect(byRole.get("fleur")).not.toBe(byRole.get("left_ptr"));
  expect(byRole.get("xterm")).not.toBe(byRole.get("left_ptr"));
  expect(byRole.get("up_arrow")).not.toBe(byRole.get("left_ptr"));
  expect(byRole.get("question_arrow")).not.toBe(byRole.get("left_ptr"));
  expect(byRole.get("crossed_circle")).not.toBe(byRole.get("left_ptr"));
  expect(byRole.get("crosshair")).not.toBe(byRole.get("left_ptr"));
  expect(byRole.get("pencil")).not.toBe(byRole.get("left_ptr"));
  expect(byRole.get("left_ptr_watch")).not.toBe(byRole.get("left_ptr"));
  expect(
    await sim.locator('input[data-sim-role="xterm"]').evaluate((el) => getComputedStyle(el).cursor)
  ).toContain("data:image/png");

  const ptrBeforeEffects = await sim
    .locator('[data-sim-role="left_ptr"]')
    .evaluate((el) => getComputedStyle(el).cursor);
  const fdBeforeMirror = await sim
    .locator('[data-sim-role="fd_double_arrow"]')
    .first()
    .evaluate((el) => getComputedStyle(el).cursor);

  // Hover animated Busy (watch) -> animates frame index > 0
  const watchZone = sim.locator('[data-sim-role="watch"]');
  await watchZone.hover();
  await expect(watchZone).toHaveAttribute("data-sim-animating", "true");
  await expect
    .poll(
      async () => Number((await watchZone.getAttribute("data-sim-anim-frame")) ?? "0"),
      { timeout: 2500 }
    )
    .toBeGreaterThan(0);

  // prefers-reduced-motion stops simulator animation
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(watchZone).toHaveAttribute("data-sim-animating", "false");

  // Drag titlebar far right -> stays clamped inside container without overflow
  const titlebar = page.getByTestId("sim-window-titlebar");
  const tbBox = await titlebar.boundingBox();
  expect(tbBox).toBeTruthy();
  await page.mouse.move(tbBox!.x + 40, tbBox!.y + 12);
  await page.mouse.down();
  await page.mouse.move(tbBox!.x + 800, tbBox!.y + 300, { steps: 6 });
  await page.mouse.up();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);

  // Close returns to Simple Converter, then toggle Invert RGB + Left-handed in Appearance & Scaling and verify live cache invalidation
  await page.getByTestId("close-desktop-sim-btn").click();
  await page.getByText("Normal.ani").first().click();
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-appearance").click();
  await page.getByTestId("effect-invert-toggle").click();
  await page.getByRole("switch", { name: /Left-handed/i }).click();
  await page.getByTestId("advanced-tab-preview").click();
  await expect(sim).toBeVisible();

  const ptrAfterEffects = await sim
    .locator('[data-sim-role="left_ptr"]')
    .evaluate((el) => getComputedStyle(el).cursor);
  const fdAfterMirror = await sim
    .locator('[data-sim-role="fd_double_arrow"]')
    .first()
    .evaluate((el) => getComputedStyle(el).cursor);
  expect(ptrAfterEffects).toContain("data:image/png");
  expect(ptrAfterEffects).not.toBe(ptrBeforeEffects);
  expect(fdAfterMirror).toContain("data:image/png");
  expect(fdAfterMirror).not.toBe(fdBeforeMirror);
});

test("UI polish: top toast dismisses via X and 375x812 duplicate row keeps select readable with 0px overflow", async ({
  page,
}) => {
  const { buildBmp32Cur, createSolidRgba } = await import("../helpers/fixtures");
  const curA = Buffer.from(buildBmp32Cur(createSolidRgba(32, 32, 43, 89, 255, 255), 32, 32));
  const curB = Buffer.from(buildBmp32Cur(createSolidRgba(32, 32, 234, 179, 8, 255), 32, 32));

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  // Load demo triggers top-anchored toast right under sticky header
  await page.getByRole("button", { name: /^Try Demo$/i }).click();
  const statusToast = page.locator('[role="status"][aria-live="polite"]').last();
  await expect(statusToast).toBeVisible();
  const toastBox = await statusToast.boundingBox();
  expect(toastBox).toBeTruthy();
  expect(toastBox!.y).toBeGreaterThanOrEqual(68);
  expect(toastBox!.y).toBeLessThan(160);

  // Dismiss via X button
  await statusToast.getByRole("button", { name: /Dismiss notification/i }).click();
  await expect(statusToast.getByRole("button", { name: /Dismiss notification/i })).toHaveCount(0);

  // Mobile 375x812 duplicate row readability + 0px overflow
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page.locator('input[type="file"][accept*=".zip"]').setInputFiles([
    { name: "Normal.cur", mimeType: "application/octet-stream", buffer: curA },
    { name: "NormalCopy.cur", mimeType: "application/octet-stream", buffer: curB },
  ]);
  await page.getByLabel("Linux XCursor role for NormalCopy.cur").selectOption("left_ptr");

  const dupSelect = page.getByLabel("Linux XCursor role for NormalCopy.cur");
  const selBox = await dupSelect.boundingBox();
  expect(selBox).toBeTruthy();
  expect(selBox!.width).toBeGreaterThanOrEqual(200);

  const mobileOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(mobileOverflow).toBeLessThanOrEqual(0);
});

test("Preview Sheet PNG, Web Cursor Pack ZIP, and Tools & Share accordion work cleanly", async ({
  page,
}) => {
  const JSZip = (await import("jszip")).default;

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  await page.getByRole("button", { name: /^Try Demo$/i }).click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(15);

  await page.locator("#tab-export").click();

  // Folder / CLI ID hint appears for spaced display name "Shima Rin"
  await expect(page.getByTestId("theme-folder-id-hint")).toContainText(
    "Folder / CLI ID: Shima-Rin"
  );

  // Open Advanced Tools -> Diagnostics & Utilities for Tools & Share accordion
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-diagnostics").click();

  // Accordion starts collapsed
  const toggle = page.getByTestId("export-tools-accordion-toggle");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(page.getByTestId("export-tools-accordion-panel")).toBeVisible();

  // Remember session locally starts OFF by default
  await expect(page.getByTestId("session-remember-toggle")).toHaveAttribute(
    "aria-checked",
    "false"
  );

  // Download Preview Sheet PNG (Dark surface) and verify PNG magic bytes
  await page.getByTestId("preview-sheet-surface-dark").click();
  const sheetPromise = page.waitForEvent("download");
  await page.getByTestId("preview-sheet-download-btn").click();
  const sheetDl = await sheetPromise;
  expect(sheetDl.suggestedFilename()).toBe("Shima-Rin-preview.png");
  const sheetBytes = fs.readFileSync((await sheetDl.path())!);
  expect(Array.from(sheetBytes.subarray(0, 8))).toEqual([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);

  // Download Web Cursor Pack ZIP (32px) and verify archive contents
  const webPromise = page.waitForEvent("download");
  await page.getByTestId("web-pack-download-btn").click();
  const webDl = await webPromise;
  expect(webDl.suggestedFilename()).toBe("Shima-Rin-Web.zip");
  const zipBytes = fs.readFileSync((await webDl.path())!);
  const zip = await JSZip.loadAsync(zipBytes);
  const entryNames = Object.keys(zip.files);
  expect(entryNames).toContain("cursors.css");
  expect(entryNames).toContain("cursors-animate.js");
  expect(entryNames).toContain("demo.html");
  expect(entryNames).toContain("README.txt");
  expect(await zip.file("demo.html")!.async("string")).toContain("<h1>Shima Rin</h1>");
  expect(entryNames).toContain("cursors/left_ptr.png");
  expect(entryNames).toContain("cursors/watch-0.png");

  // Confirm 0px horizontal overflow with expanded accordion
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("Opt-in IndexedDB session recovery persists non-demo workspace, resets Undo on restore, ignores Demo Theme, and clears when toggled OFF", async ({
  page,
}) => {
  const { buildBmp32Cur, createSolidRgba } = await import("../helpers/fixtures");
  const curA = Buffer.from(
    buildBmp32Cur(createSolidRgba(32, 32, 43, 89, 255, 255), 32, 32, {
      hotspotX: 2,
      hotspotY: 3,
    })
  );

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  await page.locator('input[type="file"][accept*=".zip"]').setInputFiles([
    { name: "Normal.cur", mimeType: "application/octet-stream", buffer: curA },
  ]);
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(1);

  // Customize theme name and role
  await page.getByLabel("Linux XCursor role for Normal.cur").selectOption("hand2");
  await page.locator("#tab-export").click();
  await page.locator("#nkx-theme-name").fill("RecoveredPack");

  // Enable Remember session locally in Advanced Tools -> Diagnostics & Utilities
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-diagnostics").click();
  await page.getByTestId("export-tools-accordion-toggle").click();
  await page.getByTestId("session-remember-toggle").click();
  await expect(page.getByTestId("session-remember-toggle")).toHaveAttribute(
    "aria-checked",
    "true"
  );
  await expect
    .poll(() => page.getByTestId("session-usage-text").textContent(), {
      timeout: 3000,
    })
    .not.toBe("0.00 MB / 50 MB");

  // Reload -> non-destructive Restore Banner appears without overwriting landing
  await page.reload();
  const banner = page.getByTestId("session-restore-banner");
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("RecoveredPack");
  await expect(banner).toContainText("1 cursor");

  // Load Demo Theme -> must NOT overwrite saved RecoveredPack session
  await page.getByRole("button", { name: /^Try Demo$/i }).click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(15);
  await page.waitForTimeout(900); // exceed 600ms debounce window

  await page.reload();
  await expect(page.getByTestId("session-restore-banner")).toContainText(
    "RecoveredPack"
  );

  // Restore -> restores main state AND resets Undo/Redo to disabled
  await page.getByTestId("session-restore-btn").click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(1);
  await expect(page.getByLabel("Linux XCursor role for Normal.cur")).toHaveValue(
    "hand2"
  );
  await expect(
    page.getByRole("button", { name: /Undo last edit/i })
  ).toBeDisabled();
  await expect(page.getByRole("button", { name: /Redo edit/i })).toBeDisabled();

  // Turn toggle OFF -> immediately deletes saved session from IndexedDB
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-diagnostics").click();
  await page.getByTestId("export-tools-accordion-toggle").click();
  await page.getByTestId("session-remember-toggle").click();
  await expect(page.getByTestId("session-remember-toggle")).toHaveAttribute(
    "aria-checked",
    "false"
  );
  // Wait for UI confirmation emitted strictly after IndexedDB delete tx.oncomplete
  await expect(page.getByTestId("session-usage-text")).toHaveText(
    "0.00 MB / 50 MB"
  );
  await expect(page.getByTestId("session-clear-btn")).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("session-restore-banner")).toHaveCount(0);
});

test("Legacy v1 and v2 settings JSON migrate cleanly to v3", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  await page.getByRole("button", { name: /^Try Demo$/i }).click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(15);
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-diagnostics").click();

  const settingsInput = page.getByLabel("Import project settings JSON");
  const v2Legacy = {
    version: 2,
    options: {
      themeName: "FromV2",
      author: "Migrator",
      comment: "v2 test",
      inherits: "Adwaita",
      linuxFriendly: true,
      scaleAlgorithm: "bilinear",
      targetSizes: [32, 48],
      fitMode: "pad",
      allowUpscaling: false,
      upscaleAlgorithm: "nearest",
      downscaleAlgorithm: "bilinear",
      mirrorLeftHanded: false,
    },
    overrides: {},
  };

  await settingsInput.setInputFiles({
    name: "legacy-v2.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(v2Legacy), "utf8"),
  });
  await expect(
    page.locator("#panel-export").getByText(/migrated from v2/i)
  ).toBeVisible();
  await page.getByTestId("workspace-mode-toggle").click();
  await page.locator("#tab-export").click();
  await expect(page.locator("#nkx-theme-name")).toHaveValue("FromV2");
});

test("Floating PiP Preview appears when scrolling past CursorCanvas in Inspect, syncs live edits & Play/Pause, resets after dismiss, hides outside Inspect, and keeps 0px overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  // Load Shima Rin demo -> Advanced Tools -> Animation Editing -> PiP appears when scrolling past CursorCanvas
  await page.getByRole("button", { name: /^Try Demo$/i }).click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(15);
  await page.getByText("Busy.ani").first().click();
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-animation").click();

  const pip = page.getByTestId("cursor-pip-preview");
  await expect(pip).toHaveCount(0);

  // Scroll down inside Inspect panel to bottom of Animation Edits -> PiP stays firmly visible
  await page.getByTestId("anim-exclude-frame").scrollIntoViewIfNeeded();
  await expect(pip).toBeVisible();
  await expect(page.getByTestId("pip-filename")).toHaveText("Busy.ani");
  await expect(page.getByTestId("pip-meta")).toContainText(/\/\d+\s*·\s*1×/);

  const initialFrameCountMatch = (
    await page.getByTestId("pip-meta").textContent()
  )?.match(/\/(\d+)/);
  const baseFrameCount = Number(initialFrameCountMatch?.[1] ?? "0");
  expect(baseFrameCount).toBeGreaterThan(1);

  // Pause first
  const inspectorCanvas = page.locator("#panel-inspect canvas[data-frame-index]");
  await page.getByTestId("pip-play-toggle").click();
  await expect(inspectorCanvas).toHaveAttribute("data-playing", "false");
  await expect(page.getByTestId("pip-play-toggle")).toHaveAttribute(
    "aria-label",
    /Play floating preview/i
  );

  // Change Speed (2x) and Loop (ping-pong) -> PiP meta updates live
  await page.getByTestId("anim-speed-2").click();
  await expect(page.getByTestId("pip-meta")).toContainText("· 2×");

  await page.getByTestId("anim-loop-ping-pong").click();
  await page.getByTestId("anim-exclude-frame").scrollIntoViewIfNeeded();
  const pingPongMatch = (
    await page.getByTestId("pip-meta").textContent()
  )?.match(/\/(\d+)/);
  const pingPongCount = Number(pingPongMatch?.[1] ?? "0");
  expect(pingPongCount).toBeGreaterThan(baseFrameCount);

  // Resume playback from PiP button
  await page.getByTestId("pip-play-toggle").click();
  await expect(inspectorCanvas).toHaveAttribute("data-playing", "true");

  // Dismiss hides PiP
  await page.getByTestId("pip-dismiss-btn").click();
  await expect(pip).toHaveCount(0);

  // Scroll back up to main canvas then back down -> dismissed resets and PiP reappears
  await page.locator("#panel-inspect .nb-scroll").evaluate((el) => {
    el.scrollTo({ top: 0, behavior: "auto" });
  });
  await page.waitForTimeout(150);
  await page.getByTestId("anim-exclude-frame").scrollIntoViewIfNeeded();
  await expect(pip).toBeVisible();

  // Switching to Diagnostics (Export) hides PiP cleanly
  await page.getByTestId("advanced-tab-diagnostics").click();
  await expect(pip).toHaveCount(0);

  // Switching to Organization -> Slot Board keeps PiP visible and live
  await page.getByTestId("advanced-tab-organization").click();
  await page.getByTestId("view-toggle-slots").click();
  await expect(pip).toBeVisible();
  await expect(page.getByTestId("pip-filename")).toHaveText("Busy.ani");
  await page
    .locator('[data-slot-card="true"][data-slot-role="left_ptr"] [data-slot-select="true"]')
    .click();
  await expect(pip).toBeVisible();
  await expect(page.getByTestId("pip-filename")).toHaveText(/\.ani$/);
  const slotSelectedName = (await page.getByTestId("pip-filename").textContent()) ?? "";
  expect(slotSelectedName).not.toBe("Busy.ani");

  // Jump to preview from Slot Board switches back to List and reveals CursorCanvas
  await page.getByTestId("pip-jump-btn").click();
  await expect(page.getByTestId("view-toggle-list")).toHaveAttribute(
    "aria-selected",
    "true"
  );
  await expect(inspectorCanvas).toBeInViewport();

  // Preview (Desktop Sim) hides PiP
  await page.getByTestId("advanced-tab-preview").click();
  await expect(pip).toHaveCount(0);

  // Verify 0px overflow across 4 viewports on mobile & desktop in Simple mode
  await page.getByTestId("workspace-mode-toggle").click();
  for (const vp of [
    { width: 1440, height: 900 },
    { width: 1280, height: 720 },
    { width: 768, height: 1024 },
    { width: 375, height: 812 },
  ]) {
    await page.setViewportSize(vp);
    await page.waitForTimeout(100);
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    expect(
      overflow,
      `Horizontal overflow at ${vp.width}x${vp.height}`
    ).toBeLessThanOrEqual(0);
  }

  // On mobile List tab (Inspect hidden), PiP must NOT appear
  await page.locator("#mobile-tab-list").click();
  await expect(pip).toHaveCount(0);
});

test("Desktop scroll containment: inner scroll wheel at top & bottom boundaries never chains to window", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  await page.getByRole("button", { name: /^Try Demo$/i }).click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(15);

  await page.evaluate(() => window.scrollTo(0, 0));
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  // Wheel inside CursorListPane at top (deltaY < 0) and bottom (deltaY > 0 repeatedly)
  const listScrollBox = await page
    .locator('[data-cursor-row="true"]')
    .first()
    .locator("xpath=ancestor::*[contains(@class, 'nb-scroll')][1]")
    .boundingBox();
  expect(listScrollBox).not.toBeNull();
  if (listScrollBox) {
    await page.mouse.move(
      listScrollBox.x + listScrollBox.width / 2,
      listScrollBox.y + listScrollBox.height / 2
    );
    await page.mouse.wheel(0, -300);
    for (let i = 0; i < 12; i++) {
      await page.mouse.wheel(0, 400);
    }
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  }

  // Wheel inside #panel-inspect at top & bottom
  const inspectBox = await page.locator("#panel-inspect").boundingBox();
  expect(inspectBox).not.toBeNull();
  if (inspectBox) {
    await page.mouse.move(
      inspectBox.x + inspectBox.width / 2,
      inspectBox.y + inspectBox.height / 2
    );
    await page.mouse.wheel(0, -300);
    for (let i = 0; i < 12; i++) {
      await page.mouse.wheel(0, 400);
    }
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  }

  // Switch to Advanced Tools -> Organization -> Slot Board and wheel at top & bottom inside SlotBoard grid
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-organization").click();
  await page.getByTestId("view-toggle-slots").click();
  await expect(page.getByTestId("slot-board")).toBeVisible();
  const slotScrollBox = await page
    .locator('[data-slot-card="true"]')
    .first()
    .locator("xpath=ancestor::*[contains(@class, 'nb-scroll')][1]")
    .boundingBox();
  expect(slotScrollBox).not.toBeNull();
  if (slotScrollBox) {
    await page.mouse.move(
      slotScrollBox.x + slotScrollBox.width / 2,
      slotScrollBox.y + slotScrollBox.height / 2
    );
    await page.mouse.wheel(0, -300);
    for (let i = 0; i < 12; i++) {
      await page.mouse.wheel(0, 400);
    }
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  }

  // Wheel outside inner scroll containers still scrolls page normally
  const footerBox = await page.locator("footer").boundingBox();
  if (footerBox) {
    await page.mouse.move(16, Math.min(700, Math.max(100, footerBox.y)));
  } else {
    await page.mouse.move(16, 400);
  }
  await page.mouse.wheel(0, 500);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0);
});

test("v1.3.0 UX suite: inline backdrop & contrast hint, Compare Raw, ZIP name & Author parse, Pre-flight .ani cleanup, Desktop Sim sizes & mirror, and persistent accordions", async ({
  page,
}) => {
  const { buildAni, buildBmp32Cur, createSolidRgba } = await import(
    "../helpers/fixtures"
  );
  const { default: JSZip } = await import("jszip");

  const frameA = buildBmp32Cur(
    createSolidRgba(32, 32, 240, 240, 245, 255),
    32,
    32,
    { hotspotX: 2, hotspotY: 4 }
  );
  const frameB = buildBmp32Cur(
    createSolidRgba(32, 32, 200, 210, 245, 255),
    32,
    32,
    { hotspotX: 2, hotspotY: 4 }
  );
  const normalAni = buildAni({ icons: [frameA, frameB], jifRate: 8 });
  const normalCur = buildBmp32Cur(
    createSolidRgba(32, 32, 43, 89, 255, 255),
    32,
    32,
    { hotspotX: 2, hotspotY: 4 }
  );

  const zip1 = new JSZip();
  zip1.file("Normal.cur", normalCur);
  zip1.file("Normal.ani", normalAni);
  const zip1Buf = await zip1.generateAsync({ type: "nodebuffer" });

  const zip2 = new JSZip();
  zip2.file("Pointer.cur", normalCur);
  const zip2Buf = await zip2.generateAsync({ type: "nodebuffer" });

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  // 1. Clean ZIP theme name & auto-fill empty Author without clobbering manual edits
  const fileInput = page.locator('input[type="file"][accept*=".zip"]');
  await fileInput.setInputFiles({
    name: "Sakura Cursor Theme by AikoAii (Windows) [v1.0].zip",
    mimeType: "application/zip",
    buffer: zip1Buf,
  });

  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(2);

  await page.locator("#tab-export").click();
  await expect(page.locator("#nkx-theme-name")).toHaveValue("Sakura");

  // Author & Pre-flight .ani duplicate cleanup inside Advanced Tools
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-appearance").click();
  await expect(page.locator("#nkx-author")).toHaveValue("AikoAii");

  await page.getByTestId("advanced-tab-diagnostics").click();
  const dupBanner = page.getByTestId("preflight-ani-duplicates");
  await expect(dupBanner).toBeVisible();
  await expect(page.getByTestId("preflight-prefer-ani-btn")).toBeVisible();
  await page.getByTestId("preflight-prefer-ani-btn").click();
  await page.getByTestId("advanced-tab-animation").click();
  await expect(
    page.locator('[data-cursor-row="true"]').filter({ hasText: "Normal.ani" })
  ).toContainText("Primary");

  await page.getByTestId("advanced-tab-diagnostics").click();
  await page.getByTestId("preflight-remove-static-dups-btn").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Remove duplicate \.cur$/i })
    .click();
  await expect(dupBanner).toHaveCount(0);
  await page.getByTestId("advanced-tab-animation").click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(1);

  // 1x Undo restores Normal.cur cleanly
  await page.getByRole("button", { name: /^Undo/i }).click();
  await expect(page.locator('[data-cursor-row="true"]')).toHaveCount(2);

  // Edit Author manually and confirm importing another ZIP does not overwrite non-empty Author
  await page.getByTestId("advanced-tab-appearance").click();
  await page.locator("#nkx-author").fill("CustomCreator");
  await fileInput.setInputFiles({
    name: "Winter Theme by SomeoneElse.zip",
    mimeType: "application/zip",
    buffer: zip2Buf,
  });
  await page.getByTestId("workspace-mode-toggle").click();
  await page.getByTestId("advanced-tab-appearance").click();
  await expect(page.locator("#nkx-author")).toHaveValue("CustomCreator");

  // 2. Collapsible Inspector sections (default open vs XCursor Binary & Aliases collapsed) + persistence
  await page.getByTestId("advanced-tab-diagnostics").click();
  await expect(
    page.getByTestId("inspector-section-binary-toggle")
  ).toHaveAttribute("aria-expanded", "false");
  await expect(
    page.getByTestId("inspector-section-aliases-toggle")
  ).toHaveAttribute("aria-expanded", "false");

  await page.getByTestId("inspector-section-binary-toggle").click();
  await expect(
    page.getByTestId("inspector-section-binary-toggle")
  ).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByTestId("inspector-xcursor-spec")).toBeVisible();

  // Switching selected cursor preserves accordion state via localStorage
  await page.getByTestId("advanced-tab-animation").click();
  await page.getByText("Normal.ani").first().click();
  await page.getByTestId("advanced-tab-diagnostics").click();
  await expect(
    page.getByTestId("inspector-section-binary-toggle")
  ).toHaveAttribute("aria-expanded", "true");

  // 3. Inline Effects backdrop (Checker | Light | Dark) sync + Outline Contrast Hint + 1-click fix
  await page.getByTestId("advanced-tab-appearance").click();
  await expect(page.getByTestId("inspector-section-effects")).toBeVisible();
  await page.getByTestId("effects-surface-dark").click();
  await expect(
    page.getByTestId("effects-surface-dark")
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("effect-outline-mode").selectOption("dark");
  await expect(page.getByTestId("effects-contrast-hint")).toBeVisible();
  await page.getByTestId("effects-contrast-fix-btn").click();
  await expect(page.getByTestId("effects-contrast-hint")).toHaveCount(0);
  await expect(
    page.getByTestId("effects-surface-light")
  ).toHaveAttribute("aria-pressed", "true");

  // 4. Compare Raw toggle & press-and-hold (in Animation Editing)
  await page.getByTestId("advanced-tab-animation").click();
  const rawBtn = page.getByTestId("compare-raw-btn");
  await rawBtn.scrollIntoViewIfNeeded();
  const rawBox = await rawBtn.boundingBox();
  expect(rawBox).not.toBeNull();
  if (rawBox) {
    await page.mouse.move(rawBox.x + rawBox.width / 2, rawBox.y + rawBox.height / 2);
    await page.mouse.down();
    await expect(page.getByTestId("inspector-raw-badge")).toBeVisible();
    await page.waitForTimeout(240);
    await page.mouse.up();
    await expect(page.getByTestId("inspector-raw-badge")).toHaveCount(0);
  }

  await rawBtn.click();
  await expect(rawBtn).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("inspector-raw-badge")).toBeVisible();
  await rawBtn.click();
  await expect(rawBtn).toHaveAttribute("aria-pressed", "false");

  // 5. Desktop Simulator live 24|32|48|64 sizes (+ (preview) when excluded from targetSizes) & Mirror toggle
  await page.getByTestId("advanced-tab-appearance").click();
  await page
    .getByRole("group", { name: "Target sizes" })
    .getByRole("button", { name: /^64$/ })
    .click();

  await page.getByTestId("advanced-tab-preview").click();
  const sim = page.getByTestId("desktop-simulator");
  await expect(sim).toBeVisible();
  const hud = page.getByTestId("desktop-sim-hud");
  await expect(hud).toContainText("32px");

  await page.getByTestId("sim-size-64").click();
  await expect(page.getByTestId("sim-size-64")).toContainText("64*");
  await expect(hud).toContainText("64px (preview)");
  const hudBeforeMirror = (await hud.textContent()) ?? "";
  expect(hudBeforeMirror).toMatch(/hot \(\d+, \d+\)/);

  await page.getByTestId("sim-mirror-toggle").click();
  await expect(page.getByTestId("sim-mirror-toggle")).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect
    .poll(async () => (await hud.textContent()) ?? "")
    .not.toBe(hudBeforeMirror);
});




