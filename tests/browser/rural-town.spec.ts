import { expect, test } from "@playwright/test";

for (const witness of [3301, 7201])
  test(
    "Medieval Croft Hamlet • fresh worker generation " + String(witness),
    async ({ page, context }, info) => {
      test.skip(process.env.SCENURGY_URBAN_QA !== "1", "Opt-in vector editor");
      test.setTimeout(180000);
      page.setDefaultTimeout(45000);
      if (process.env.SCENURGY_NO_GAMEPADS === "1")
        await context.addInitScript({
          path: "tools/provider-fixtures/no-gamepads.js",
        });
      const workers: string[] = [],
        errors: string[] = [];
      page.on("worker", (worker) => workers.push(worker.url()));
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto("/generation.html");
      const input = (name: string) => page.getByLabel(name, { exact: true });
      const choice = (name: string) => page.getByRole("combobox", { name, exact: true });
      const action = (name: string) => page.getByRole("button", { name, exact: true });
      await choice("Example").selectOption({ label: "Medieval Croft Hamlet" });
      await expect(input("Seed")).toHaveValue("3301");
      await expect(choice("Era")).toHaveValue("medieval");
      await expect(choice("Building tradition")).toHaveValue("rural-croft");
      if (witness !== 3301) {
        await input("Seed").fill(String(witness));
        const download = page.waitForEvent("download");
        await action("Export").click();
        const file = await (await download).path();
        if (!file) throw Error("No exported map");
        await choice("Example").selectOption({ label: "Seed only · exterior" });
        await input("Open vector map").setInputFiles(file);
        await expect(page.getByRole("status")).toContainText("Imported 2 features");
        await expect(input("Seed")).toHaveValue(String(witness));
      }
      await input("Page X").fill("-1");
      await expect(input("Page Z")).toHaveValue("0");
      await choice("Extent").selectOption("0");
      await choice("Geometry").selectOption("0");
      await choice("Horizon").selectOption("3");
      const ready = page.locator('canvas[data-ready="true"]'),
        failure = page.getByRole("alert");
      await expect(ready).toHaveCount(0);
      await action("Generate").click();
      await ready.or(failure).first().waitFor({ timeout: 90000 });
      expect(await failure.allTextContents()).toEqual([]);
      expect(workers.some((worker) => worker.includes("generation.worker"))).toBe(true);
      await expect(ready).toHaveAttribute("data-page", "-1:0");
      await expect(ready).toHaveAttribute("data-horizon", "48");
      await expect(choice("Material quality")).toHaveValue("hd");
      const size = Number(await ready.getAttribute("data-packet-bytes"));
      expect(size).toBeGreaterThan(0);
      expect(size).toBeLessThanOrEqual(96 * 1024 * 1024);
      await page.screenshot({ path: info.outputPath("hamlet.png") });
      await action("Street").click();
      await expect(ready).toHaveAttribute("data-view", "Street");
      await page.screenshot({ path: info.outputPath("lane.png") });
      expect(errors).toEqual([]);
    },
  );
