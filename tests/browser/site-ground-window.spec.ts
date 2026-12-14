import { test, expect, type Page } from "@playwright/test";
import { draftRoad, watchRoad } from "./ground-control";

for (const north of [false, true])
  test(
    north
      ? "leaves a cold survey on a perpendicular 3.8 metre road, then walks home"
      : "continues on foot through a live signed road and returns without a spectator jump",
    async ({ page, context }, info) => {
      test.setTimeout(330000);
      const errors: Error[] = [];
      const neighbour = north ? "frontier:0:-1" : "frontier:-1:0";
      const journey = async (p: Page, cold: boolean) => {
        p.on("pageerror", (e) => errors.push(e));
        const status = p.locator("#status");
        const button = (name: string) => p.getByRole("button", { name, exact: true });
        if (cold) {
          // The signed World is cold. Arm the passive submission probe on
          // the new canvas before its renderer mounts; never supply a pose.
          await p.addInitScript(() => {
            const lens = new MutationObserver(() => {
              const canvas = document.querySelector("#viewport");
              if (canvas) {
                canvas.setAttribute("data-measure-ground", "");
                lens.disconnect();
              }
            });
            lens.observe(document, { subtree: true, childList: true });
          });
          await p.goto("/");
          await p.getByRole("link", { name: "Continue", exact: true }).click();
          await expect(status).toHaveAttribute("data-view", "perspective", { timeout: 45000 });
          await expect(status).not.toHaveAttribute("data-frontier-active", "true");
        } else await draftRoad(p, north);
        const observer = await watchRoad(p, north);
        const stage = () => observer.evaluate((m) => m.progress());
        if (!cold) await button("Generate from JSON").click();
        await expect(status).toContainText("1 plot planned beyond", { timeout: 60000 });
        await expect(button("Prepare road")).toBeHidden();
        await button("Walk on ground").click();
        await expect(status).toHaveAttribute("data-view", "walking", { timeout: 25000 });
        await expect.poll(async () => (await stage()).opened, { timeout: 15000 }).toBeDefined();
        await button("Prepare road").click();
        const advance = button("Continue on foot");
        await expect(advance).toBeVisible();
        await expect(advance).toBeDisabled();
        await expect(button("Return to orbit")).toBeDisabled();
        await p.keyboard.down("s");
        try {
          await expect
            .poll(async () => (await stage()).refusedFrames, { timeout: 15000 })
            .toBeGreaterThan(0);
          await expect(advance).toBeEnabled({ timeout: 45000 });
        } finally {
          await p.keyboard.up("s");
        }
        await expect(status).toHaveAttribute("data-road-walk", "ready");
        await expect(status).toHaveAttribute("data-frontier-active", "true");
        await expect(status).toHaveAttribute("data-collision-ready", "true");
        expect((await stage()).progressM).toBe(0);
        expect((await stage()).support).toBe("survey:land");
        await advance.click();
        await expect(p.locator("#viewport")).toBeFocused();
        await p.keyboard.down("s");
        try {
          await expect
            .poll(async () => (await stage()).progressM, { timeout: 60000, intervals: [250] })
            .toBeGreaterThan(15.3);
        } finally {
          await p.keyboard.up("s");
        }
        await expect(status).toHaveAttribute("data-road-walk", "walking", { timeout: 45000 });
        await expect(status).toHaveAttribute("data-frontier-signature", /^[a-f0-9]{64}$/);
        const cut = await stage();
        expect(cut.support).toBe(neighbour);
        expect(cut.visits).toBe(3);
        const identity = await status.evaluate((n) =>
          Object.fromEntries(Object.entries(n.dataset)),
        );
        expect(Number(identity.frontierWindows)).toBeGreaterThanOrEqual(3);
        expect(identity.frontierPeakRunning).toBe("3");
        expect(Number(identity.frontierReservationCeiling)).toBeLessThanOrEqual(161 * 1024 * 1024);
        await button("Return to survey").click();
        await expect(status).toHaveAttribute("data-road-walk", "walking");
        expect((await stage()).progressM).toBe(cut.progressM);
        if (!cold) await p.screenshot({ path: info.outputPath("on-foot-beyond.png") });
        await p.keyboard.down("w");
        try {
          await expect
            .poll(async () => (await stage()).progressM, { timeout: 60000, intervals: [180] })
            .toBeLessThan(5);
        } finally {
          await p.keyboard.up("w");
        }
        expect((await stage()).support).toBe("survey:land");
        const end = await stage();
        const reservation = await status.evaluate(({ dataset: d }) => ({
          pages: Number(d.frontierPeakChargedBytes),
          ceiling: Number(d.frontierReservationCeiling),
          running: Number(d.frontierPeakRunning),
          calls: Number(d.frontierLoads),
          trips: Number(d.frontierTrips),
          forecasts: Number(d.frontierForecasts),
          hits: Number(d.frontierForecastHits),
          windows: Number(d.frontierWindows),
        }));
        expect(reservation.running).toBe(3);
        expect(reservation.calls).toBe(55);
        expect(reservation.forecasts).toBe(2);
        expect(reservation.hits).toBe(2);
        expect(reservation.trips).toBeGreaterThanOrEqual(Math.ceil(reservation.calls / 3));
        expect(reservation.trips).toBeLessThan(reservation.calls);
        expect(reservation.pages).toBeGreaterThanOrEqual(75 * 1024 * 1024);
        expect(reservation.ceiling).toBe(reservation.pages + 8 * 1024 * 1024);
        expect(reservation.ceiling).toBeLessThanOrEqual(161 * 1024 * 1024);
        await button("Return to survey").click();
        await expect(status).toHaveAttribute("data-road-walk", "survey");
        await expect(status).not.toHaveAttribute("data-frontier-active", "true");
        await expect.poll(async () => (await stage()).last).toBeGreaterThan(Number(end.last));
        const report = await observer.evaluate((m) => m.finish());
        await info.attach(north ? "north-walk.json" : cold ? "cold-walk.json" : "first-walk.json", {
          body: JSON.stringify(
            {
              ...report,
              reservation,
            },
            null,
            2,
          ),
          contentType: "application/json",
        });
        expect(report.issue).toBeUndefined();
        expect(report.complete).toBe(true);
        expect(report.first?.[north ? 2 : 0]).toBe(north ? -19 : -21.5);
        expect(report.rebases).toBeGreaterThanOrEqual(4);
        expect(report.handoffs).toMatchObject([
          { from: "survey:land", to: neighbour },
          { from: neighbour, to: "survey:land" },
        ]);
        expect(report.heldPhaseMs.window).toBeGreaterThan(0);
        expect(Object.values(report.heldPhaseMs).reduce((a, b) => a + b, 0)).toBeCloseTo(
          report.totalHoldMs,
          3,
        );
        expect(report.firstHold?.reason).toBe("Incomplete:coverage");
        expect(report.intervals.hold.count).toBeGreaterThan(0);
        expect(report.intervals.retreat.count).toBeGreaterThan(0);
        expect(report.progressM).toBeCloseTo(end.progressM, 8);
        expect(report.held).toBe(false);
        await button("Return to orbit").click();
        return identity;
      };
      // Independent control: issue another World with a perpendicular road and
      // another pitch, then enter it cold. Never combine the two timing ledgers.
      const createOnly = async () => {
        page.on("pageerror", (e) => errors.push(e));
        await draftRoad(page, true);
        await page.getByRole("button", { name: "Generate from JSON" }).click();
        const status = page.locator("#status");
        await expect(status).toContainText("1 plot planned beyond", { timeout: 60000 });
        return status.evaluate((n) => Object.fromEntries(Object.entries(n.dataset)));
      };
      const before = north ? await createOnly() : await journey(page, false);
      await page.getByRole("button", { name: "Save checkpoint" }).click();
      await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
        "Checkpoint saved.",
      );
      await page.getByRole("button", { name: "Close world" }).click();
      await expect.poll(() => page.workers().length).toBe(0);
      const cold = await context.newPage();
      const again = await journey(cold, true);
      for (const key of north
        ? ["worldId", "worldRevision"]
        : [
            "worldId",
            "worldRevision",
            "frontierSource",
            "frontierRecipe",
            "frontierSignature",
            "frontierX",
            "frontierZ",
            "frontierDistricts",
            "frontierBodies",
          ]) {
        expect(again[key], key).toBeDefined();
        expect(again[key], key).toBe(before[key]);
      }
      expect(errors).toEqual([]);
    },
  );
