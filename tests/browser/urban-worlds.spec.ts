import { expect, test } from "@playwright/test";

// Opt-in: this matrix starts six independent native workspaces. Each row
// goes through the same editor controls as a hand-drawn map, not a test scene.
const samples = [
  ["Hillside homes", 909, -1, 1, true],
  ["Tram boulevard", 273, 0, 0, true],
  ["Beachfront promenade", 588, 1, 1, true],
  ["Snowbound neighbourhood", 6225, 0, 0, false],
  ["Freeway and construction corridor", 1169, 1, -1, false],
  ["Island causeway", 1409, -2, 0, false],
] as const;

for (const [name, seed, x, z, flight] of samples)
  test("Urban Worlds · " + name, async ({ page, context }, info) => {
    test.skip(process.env.SCENURGY_URBAN_QA !== "1", "Opt-in modern editor matrix");
    test.setTimeout(195000);
    page.setDefaultTimeout(45000);
    if (process.env.SCENURGY_NO_GAMEPADS === "1")
      await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
    const errors: string[] = [],
      workers: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("worker", (worker) => workers.push(worker.url()));
    await page.goto("/generation.html");
    const button = (label: string) => page.getByRole("button", { name: label, exact: true });
    const input = (label: string) => page.getByLabel(label, { exact: true });
    const choice = (label: string) => page.getByRole("combobox", { name: label, exact: true });
    await choice("Example").selectOption({ label: name });
    await expect(input("Seed")).toHaveValue(String(seed));
    if (name === "Freeway and construction corridor") {
      const file = page.waitForEvent("download");
      await button("Export").click();
      const path = await (await file).path();
      await button("Clear").click();
      await input("Open vector map").setInputFiles(path);
      await expect(page.getByRole("status")).toContainText("Imported 5 features");
      await expect(input("Seed")).toHaveValue(String(seed));
    }
    if (name === "Snowbound neighbourhood") {
      await expect(input("Snow cover")).toHaveAttribute("aria-valuetext", "0.86");
      await page.getByRole("button", { name: /Sheltered-yard/ }).click();
      await expect(input("Snow cover")).toHaveAttribute("aria-valuetext", "0.25");
    }
    if (name === "Hillside homes") {
      await page.getByRole("button", { name: /Preserve/ }).click();
      await expect(input("Density")).toHaveAttribute("aria-valuetext", "0");
    }
    for (const [axis, value] of [
      ["Page X", x],
      ["Page Z", z],
    ] as const) {
      await input(axis).fill(String(value));
      await input(axis).blur();
    }
    await choice("Extent").selectOption("0");
    await choice("Geometry").selectOption("0");
    await choice("Horizon").selectOption(flight ? "3" : "0");
    await button("Generate").click();
    const canvas = input("Generated 3D world");
    const failure = page.getByRole("alert");
    await page.locator('canvas[data-ready="true"]').or(failure).first().waitFor({ timeout: 90000 });
    expect(await failure.allTextContents()).toEqual([]);
    expect(workers.some((url) => /generation\.worker/.test(url))).toBe(true);
    await expect(canvas).toHaveAttribute("data-page", [x, z].join(":"));
    await expect(canvas).toHaveAttribute("data-view", "Aerial");
    await expect(canvas).toHaveAttribute("data-horizon", flight ? "48" : "0");
    await expect(choice("Material quality")).toHaveValue("hd");
    const windowBytes = Number(await canvas.getAttribute("data-packet-bytes"));
    expect(windowBytes).toBeGreaterThan(0);
    // This is the entire visible window (owners + optional horizon), not
    // the 16 MiB individual packet limit enforced by readPacket on both ends.
    expect(windowBytes).toBeLessThanOrEqual(96 * 1024 * 1024);
    const stats = page.getByText(/initial draw calls/);
    await expect(stats).toContainText("triangles");
    await info.attach("window", {
      contentType: "application/json",
      body: JSON.stringify({
        seed,
        x,
        z,
        windowBytes,
        instances: await canvas.getAttribute("data-instances"),
        initial: await stats.textContent(),
        worker: await page.getByText(/worker slots/).textContent(),
      }),
    });
    await page.screenshot({ path: info.outputPath("aerial.png") });
    if (flight) {
      await button("Survey").click();
      await expect(canvas).toHaveAttribute("data-view", "Survey");
      await page.screenshot({ path: info.outputPath("survey.png") });
      await button("Aerial").click();
      // Keep click latency distinct from the first published moving eye.
      // Slow software rasterization isn't evidence of a missing control.
      const fly = button("Fly");
      // Browser marks share a monotonic clock. Trial measures the automation
      // checks, not pointer delivery. Observe the real control and canvas;
      // do not add an application test API or simulate a successful click.
      await fly.evaluate((target) => {
        const rendered = document.querySelector('canvas[data-ready="true"]');
        if (!rendered) throw Error("Missing published world");
        const mark = (label: string) => {
          performance.mark("qa-flight:" + label);
        };
        const observe = (el: Element, attr: string) => {
          const observer = new MutationObserver(() => {
            mark(attr);
            observer.disconnect();
          });
          observer.observe(el, { attributes: true, attributeFilter: [attr] });
        };
        observe(target, "aria-pressed");
        observe(rendered, "data-eye");
        for (const event of ["pointerdown", "click"])
          target.addEventListener(
            event,
            () => {
              mark(event);
            },
            { capture: true, once: true },
          );
        mark("armed");
      });
      const probe = Date.now();
      await fly.click({ trial: true });
      await page.evaluate(() => {
        performance.mark("qa-flight:dispatch");
      });
      const request = Date.now();
      await fly.click();
      const clicked = Date.now();
      await expect(button("Fly")).toHaveAttribute("aria-pressed", "true");
      await expect(canvas).toHaveAttribute("data-follow", "streaming", { timeout: 35000 });
      await expect(canvas).toHaveAttribute("data-eye", /.+/, { timeout: 30000 });
      const ready = Date.now();
      const eye = await canvas.getAttribute("data-eye");
      await page.keyboard.down("d");
      try {
        await expect(canvas).not.toHaveAttribute("data-eye", eye ?? "", { timeout: 30000 });
      } finally {
        await page.keyboard.up("d");
      }
      await page.keyboard.press("Escape");
      await expect(button("Fly")).toHaveAttribute("aria-pressed", "false");
      await info.attach("flight", {
        contentType: "application/json",
        body: JSON.stringify({
          trialMs: request - probe,
          requestToClickMs: clicked - request,
          clickToReadMs: ready - clicked,
          eye,
          moved: await canvas.getAttribute("data-eye"),
          marks: await page.evaluate(() =>
            performance
              .getEntriesByType("mark")
              .filter(({ name }) => name.startsWith("qa-flight:"))
              .map(({ name, startTime }) => [name, startTime]),
          ),
        }),
      });
      await button("Street").click();
      await expect(canvas).toHaveAttribute("data-view", "Street");
      await page.screenshot({ path: info.outputPath("street.png") });
    }
    expect(await failure.allTextContents()).toEqual([]);
    expect(errors).toEqual([]);
  });
