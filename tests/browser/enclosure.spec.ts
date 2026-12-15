import { inferredBorough } from "../integration/vector/enclosure-map";
import { expect, test } from "@playwright/test";

/** Exercise feature references in the real editor before starting a worker.
 * The map itself must survive export; the generator cannot rebuild the
 * controls by recognizing the example's display name or seed. */
for (const auto of [false, true])
  test(
    "Double-wall Borough • " + (auto ? "Auto 1024" : "Edited 829"),
    async ({ page, context }, info) => {
      test.skip(process.env.SCENURGY_URBAN_QA !== "1", "Opt-in vector editor");
      test.setTimeout(195000);
      page.setDefaultTimeout(45000);
      if (process.env.SCENURGY_NO_GAMEPADS === "1")
        await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
      const workers: string[] = [],
        errors: string[] = [];
      page.on("worker", (w) => workers.push(w.url()));
      page.on("pageerror", (e) => errors.push(e.message));
      const choice = (name: string) => page.getByRole("combobox", { name, exact: true });
      const input = (name: string) => page.getByLabel(name, { exact: true });
      const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
      const district = page.getByRole("button", { name: /Upper-borough/ });
      const ready = page.locator('canvas[data-ready="true"]'),
        error = page.getByRole("alert");
      await page.goto("/generation.html");
      if (auto) {
        await input("Open vector map").setInputFiles({
          name: "inferred.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify(inferredBorough())),
        });
        await expect(page.getByRole("status")).toContainText("Imported 3 features");
        await expect(input("Seed")).toHaveValue("1024");
        await district.click();
        await expect(choice("Gate approach")).toHaveValue("Straight");
        await expect(choice("Outer wall contour")).toHaveValue("");
        await expect(choice("Inner wall contour")).toHaveValue("");
      } else {
        await choice("Example").selectOption({ label: "Double-wall Borough" });
        await expect(input("Seed")).toHaveValue("829");
        await district.click();
        await expect(choice("Gate approach")).toHaveValue("South-ascent");
        await click("Auto both contours");
        await expect(choice("Inner wall contour")).toHaveValue("");
        await choice("Outer wall contour").selectOption("Low-trace");
        await expect(page.getByText(/Both contours are required/)).toBeVisible();
        await choice("Inner wall contour").selectOption("High-trace");
        await choice("Gate approach").selectOption("Upper-place");
        await click("Global context");
        await click("Generate");
        await expect(error).toContainText(/Enclosure/, { timeout: 60000 });
        await expect(district).toHaveAttribute("aria-pressed", "true");
        await expect(ready).toHaveCount(0);
        await choice("Gate approach").selectOption("South-ascent");
        const pending = page.waitForEvent("download");
        await click("Export");
        const file = await (await pending).path();
        await choice("Example").selectOption({ label: "Seed only · exterior" });
        await input("Open vector map").setInputFiles(file);
        await expect(page.getByRole("status")).toContainText("Imported 11 features");
        await district.click();
        await expect(choice("Gate approach")).toHaveValue("South-ascent");
        await expect(choice("Outer wall contour")).toHaveValue("Low-trace");
        await expect(choice("Inner wall contour")).toHaveValue("High-trace");
      }
      await click("Global context");
      await expect(choice("Era")).toHaveValue("medieval");
      await expect(choice("Building tradition")).toHaveValue(
        auto ? "warm-masonry" : "timber-merchant",
      );
      await expect(input("Page X")).toHaveValue("0");
      await expect(input("Page Z")).toHaveValue("0");
      await choice("Geometry").selectOption("0");
      await choice("Extent").selectOption("1");
      await choice("Horizon").selectOption("3");
      await click("Generate");
      await ready.or(error).first().waitFor({ timeout: 100000 });
      expect(await error.allTextContents()).toEqual([]);
      expect(workers.some((w) => w.includes("generation.worker"))).toBe(true);
      await expect(ready).toHaveAttribute("data-horizon", "40");
      await expect(ready).toHaveAttribute("data-page", "0:0");
      await expect(choice("Material quality")).toHaveValue("hd");
      const bytes = Number(await ready.getAttribute("data-packet-bytes"));
      expect(bytes).toBeGreaterThan(0);
      expect(bytes).toBeLessThanOrEqual(96 * 1024 * 1024);
      await info.attach("native", {
        contentType: "application/json",
        body: JSON.stringify({
          bytes,
          stats: await page.getByText(/initial draw calls/).textContent(),
        }),
      });
      await page.screenshot({ path: info.outputPath("aerial.png") });
      await click("Street");
      await expect(ready).toHaveAttribute("data-view", "Street");
      await page.screenshot({ path: info.outputPath("street.png") });
      expect(errors).toEqual([]);
    },
  );
