import { expect, test } from "@playwright/test";

// Like the modern smoke, this exercises a real drawing, renderer and worker.
// No earlier successful packet can satisfy the fresh-page ready assertion.
for (const witness of [342, 425])
  test(
    "Warm Masonry Hilltown • cross-ward hill town " + String(witness),
    async ({ page, context }, info) => {
      test.skip(process.env.SCENURGY_URBAN_QA !== "1", "Opt-in vector editor");
      test.setTimeout(180000);
      page.setDefaultTimeout(45000);
      if (process.env.SCENURGY_NO_GAMEPADS === "1")
        await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
      const errors: string[] = [],
        workers: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("worker", (w) => workers.push(w.url()));
      await page.goto("/generation.html");
      const input = (name: string) => page.getByLabel(name, { exact: true });
      const choice = (name: string) => page.getByRole("combobox", { name, exact: true });
      const action = (name: string) => page.getByRole("button", { name, exact: true });
      await choice("Example").selectOption({ label: "Warm Masonry Hilltown" });
      await expect(input("Seed")).toHaveValue("342");
      if (witness !== 342) {
        await input("Seed").fill(String(witness));
        const download = page.waitForEvent("download");
        await action("Export").click();
        const file = await (await download).path();
        await choice("Example").selectOption({ label: "Seed only · exterior" });
        await expect(choice("Building tradition")).toHaveValue("");
        await input("Open vector map").setInputFiles(file);
        await expect(page.getByRole("status")).toContainText("Imported 17 features");
        await expect(input("Seed")).toHaveValue(String(witness));
      }
      await expect(choice("Era")).toHaveValue("medieval");
      await expect(choice("Building tradition")).toHaveValue("warm-masonry");
      await expect(input("Page X")).toHaveValue("0");
      await expect(input("Page Z")).toHaveValue("1");
      await choice("Extent").selectOption("1");
      await choice("Geometry").selectOption("0");
      await choice("Horizon").selectOption("3");
      const ready = page.locator('canvas[data-ready="true"]'),
        failure = page.getByRole("alert");
      await expect(ready).toHaveCount(0);
      await action("Generate").click();
      await ready.or(failure).first().waitFor({ timeout: 90000 });
      expect(await failure.allTextContents()).toEqual([]);
      expect(workers.some((w) => w.includes("generation.worker"))).toBe(true);
      await expect(ready).toHaveAttribute("data-page", "0:1");
      await expect(ready).toHaveAttribute("data-horizon", "40");
      await expect(choice("Material quality")).toHaveValue("hd");
      const size = Number(await ready.getAttribute("data-packet-bytes"));
      expect(size).toBeGreaterThan(0);
      expect(size).toBeLessThanOrEqual(96 * 1024 * 1024);
      await info.attach("native", {
        contentType: "application/json",
        body: JSON.stringify({
          bytes: size,
          stats: await page.getByText(/initial draw calls/).textContent(),
        }),
      });
      await page.screenshot({ path: info.outputPath("wards.png") });
      await action("Street").click();
      await expect(ready).toHaveAttribute("data-view", "Street");
      await page.screenshot({ path: info.outputPath("street.png") });
      expect(errors).toEqual([]);
    },
  );
