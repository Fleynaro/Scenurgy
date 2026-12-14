import { expect, test } from "@playwright/test";
import { inspect } from "./gallery-damage-fixture";

// The same Flight controller must pick a transparent surface without
// cutting away the rest of the car, and let a crown move without kicking
// the rooted stump. Use canvas-height offsets from the fitted view so the
// picks don't depend on monitor width. No geometry or worker reply is mocked.
for (const specimen of [
  {
    key: "vehicles/modern-car",
    part: "cabin.windshield",
    offset: -0.091,
    height: 0.449,
    rooted: false,
  },
  { key: "nature/branching-tree", part: "stem", offset: -0.035, height: 0.711, rooted: true },
]) {
  test(
    "Flight changes the picked surface and resets the HD frame: " + specimen.key,
    async ({ page }, info) => {
      const { arm, button, canvas, capture, failures, range } = await inspect(
        page,
        info,
        specimen.key,
      );
      const workers = page.workers();
      const names = await Promise.all(workers.map((worker) => worker.evaluate(() => self.name)));
      expect(names).toContain("model-gallery");
      await arm();
      await page.getByLabel("Freeze on hit").check();
      await page.getByLabel("Impact tool").selectOption("pulse");
      await page.getByLabel("Impact radius").press(specimen.rooted ? "End" : "Home");
      if (specimen.rooted) await page.getByLabel("Impact power").press("End");

      const intact = await capture("intact");
      const size = await canvas.boundingBox();
      if (!size) throw Error("Missing flight canvas");
      await canvas.click({
        position: {
          x: size.width / 2 + size.height * specimen.offset,
          y: size.height * specimen.height,
        },
      });
      await expect(range).toHaveAttribute("data-hits", "1", { timeout: 40000 });
      await expect(button("Resume effects")).toBeVisible({ timeout: 18000 });
      await expect(range.getByTitle(specimen.part, { exact: true })).toBeVisible();
      await expect(range).toHaveAttribute("data-removed", /^[1-9]/);
      await expect(range).toHaveAttribute("data-pieces", /^[1-9]/);
      if (specimen.rooted) {
        await expect(range).toHaveAttribute("data-sections", /^[1-9]/);
        await expect(range).toHaveAttribute("data-body-drift", "0");
      } else {
        await expect(range).toHaveAttribute("data-sections", "0");
        expect(Number(await range.getAttribute("data-body-drift"))).toBeGreaterThan(0);
      }
      expect(await capture("contact")).not.toBe(intact);
      await page.screenshot({ path: info.outputPath("flight.png") });

      await button("Reset damage").click();
      await expect(range).toHaveAttribute("data-hits", "0", { timeout: 20000 });
      await expect(range).toHaveAttribute("data-damage", "armed", { timeout: 20000 });
      for (const counter of ["body-drift", "removed", "sections", "pieces"])
        await expect(range).toHaveAttribute("data-" + counter, "0");
      expect(await capture("reset")).toBe(intact);
      expect(failures).toEqual([]);
    },
  );
}
