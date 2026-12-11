import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

test.use({ actionTimeout: 10000 });

/** @param page - The standard player route. @param title - Public example title.
 * @returns A report opened after a committed projection becomes visible. */
async function launch(page: Page, title: string) {
  await page.goto("/world.html");
  await page.getByText("Ready-made examples", { exact: true }).click();
  await page.getByRole("button", { name: title, exact: true }).click();
  await expect(page.locator("#status")).toContainText(title + " ready");
  await page.locator("#world-create").click();
  await expect(page.locator("#status")).toHaveAttribute("data-visual-ready", "true", {
    timeout: 45000,
  });
  await page.getByRole("button", { name: "Generation report" }).click();
  const dialog = page.getByRole("dialog", { name: "Generation report" });
  await expect(dialog.getByRole("region", { name: "Entities", exact: true })).toBeVisible();
  return dialog;
}

/** @param page - A committed site with native indexed geometry.
 * @returns Actual WebGL submissions across two paint opportunities. The hook is
 * local to this canvas and removed before the next action, including on failure. */
async function siteDraws(page: Page) {
  return page.locator("#viewport").evaluate(async (node) => {
    if (!(node instanceof HTMLCanvasElement)) throw Error("Missing viewport");
    const gl = node.getContext("webgl2");
    if (!gl) throw Error("Missing site WebGL context");
    const draw = gl.drawElements.bind(gl);
    let draws = 0;
    gl.drawElements = (mode, count, type, offset) => {
      draws++;
      draw(mode, count, type, offset);
    };
    try {
      for (let i = 0; i < 2; i++)
        await new Promise<void>((done) => {
          requestAnimationFrame(() => {
            done();
          });
        });
      return draws;
    } finally {
      gl.drawElements = draw;
    }
  });
}

test("catalog is searchable before launch, with asset, source, types and reversible navigation", async ({
  page,
}, info) => {
  await page.goto("/world.html");
  const opener = page.getByRole("button", { name: "Rule explorer" });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Rule explorer" });
  await dialog.getByLabel("Asset pack", { exact: true }).selectOption("Settlement");
  await dialog.getByLabel("Scope", { exact: true }).selectOption("Player");
  const query = dialog.getByRole("searchbox");
  await query.fill("site:supply.shelter");
  const detail = dialog.getByRole("article");
  await expect(detail).toContainText("site:supply.shelter");
  await expect(detail).toContainText(
    "asset-packs/settlement/semantics/rules/site-service.rules.ts",
  );
  await expect(detail).toContainText("site:House");
  await page.screenshot({ path: info.outputPath("catalog.png") });
  await detail.getByRole("button", { name: "site:House", exact: true }).click();
  await expect(detail).toContainText("Parent types");
  await dialog.getByRole("button", { name: "Previous record" }).click();
  await expect(query).toHaveValue("site:supply.shelter");
  await query.fill("nonsense zzzz");
  await expect(dialog).toContainText("No matches");
  await dialog.getByRole("button", { name: "Clear filters" }).click();
  await expect(query).toHaveValue("");
  expect(page.workers()).toHaveLength(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test("an abstract request links its predicate to the committed providers and exports evidence", async ({
  page,
}, info) => {
  const dialog = await launch(page, "A seated workspace");
  const req = dialog.getByRole("region", { name: "Requirements", exact: true });
  await expect(req).toContainText("Seated Work");
  const applied = dialog.getByRole("region", { name: "Applied rules", exact: true });
  await expect(applied.locator(".gx-row")).toHaveCount(4);
  await page.screenshot({ path: info.outputPath("report.png") });
  await req.locator(".gx-row").first().click();
  const detail = dialog.getByRole("article");
  await expect(detail).toContainText("Triggered rules");
  await detail.getByRole("button", { name: /surface for seated work/i }).click();
  await expect(detail).toContainText("layout:provideSurface");
  await expect(detail).toContainText("Run evidence");
  await detail.locator(".gx-effect").first().getByRole("button", { name: /Table/ }).first().click();
  await expect(detail).toContainText("interior:joineryTable");
  await expect(detail).toContainText("Rules involving this entity");
  await dialog
    .getByRole("navigation")
    .getByRole("button", { name: /Search trace/ })
    .click();
  await dialog.getByLabel("Outcome", { exact: true }).selectOption("Considered");
  await dialog.getByRole("searchbox").fill("interior:joineryTable");
  await expect(detail.getByRole("region", { name: "Provider offers" })).toContainText(
    "interior:joineryTable",
  );
  await page.screenshot({ path: info.outputPath("trace.png") });
  await detail
    .getByRole("button", { name: /Specialist call/ })
    .last()
    .click();
  await expect(detail).toContainText("Accepted");
  await expect(detail).toContainText("Matching published binding");
  await dialog.getByLabel("Outcome", { exact: true }).selectOption("Verified");
  await expect(detail).toContainText("Joint verification");
  const pending = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download report" }).click();
  const report = JSON.parse(await readFile(await (await pending).path(), "utf8")) as unknown;
  expect(report).toMatchObject({
    kind: "GenerationReport",
    run: {
      phase: "Committed",
      seed: "41047",
      trace: expect.arrayContaining([
        expect.objectContaining({ phase: "providers", outcome: "considered" }),
        expect.objectContaining({ phase: "verification", outcome: "verified" }),
        expect.objectContaining({ phase: "resolution", outcome: "accepted" }),
      ]),
      request: { ir: { entities: [], constraints: [{ id: "equip" }] } },
      evidence: {
        entities: expect.arrayContaining([expect.objectContaining({ type: "interior:Chair" })]),
      },
    },
  });
  await dialog.getByRole("button", { name: "Close inspector" }).click();
  await page.getByRole("button", { name: "Close world" }).click();
  await expect.poll(() => page.workers().length).toBe(0);
});

test("local rules, overrides and a fresh run stay separate", async ({ page }, info) => {
  const dialog = await launch(page, "Two worktables");
  const menu = dialog.getByRole("navigation");
  await menu.getByRole("button", { name: /Applied rules/ }).click();
  await dialog.getByLabel("Asset pack", { exact: true }).selectOption("Request");
  await expect(dialog.locator(".gx-list .gx-row")).toHaveCount(2);
  await dialog.getByRole("searchbox").fill("local:group.east");
  await expect(dialog.getByRole("article")).toContainText("local:group.east");
  await expect(dialog.getByRole("article")).toContainText("World.Generate.rules");
  await page.screenshot({ path: info.outputPath("director.png") });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Close world" }).click();
  await page.getByText("Ready-made examples", { exact: true }).click();
  await page.getByRole("button", { name: "One seat turned away", exact: true }).click();
  await expect(page.locator("#status")).toContainText("One seat turned away ready");
  await page.locator("#world-create").click();
  await expect(page.locator("#status")).toHaveText("5 pieces ready", { timeout: 45000 });
  await page.getByRole("button", { name: "Generation report" }).click();
  await menu.getByRole("button", { name: /Applied rules/ }).click();
  await dialog.getByRole("searchbox").fill("local:group.east");
  await expect(dialog).toContainText("No matches");
  await dialog.getByRole("searchbox").fill("orientation");
  await expect(dialog.getByRole("article")).toContainText("Suppressed");
  await expect(dialog.getByRole("article")).toContainText("replacement from");
  await page.screenshot({ path: info.outputPath("override.png") });
});

test("a quantified site keeps requested counts separate from inferred seats, including after recovery", async ({
  page,
}, info) => {
  const dialog = await launch(page, "Field school");
  await expect(dialog).toContainText("Count(class, 3, 5)");
  await page.screenshot({ path: info.outputPath("site.png") });
  await dialog
    .getByRole("navigation")
    .getByRole("button", { name: /Applied rules/ })
    .click();
  await dialog.getByRole("searchbox").fill("site:require.work");
  await expect(dialog.getByRole("article")).toContainText("site:require.work");
  await expect(dialog.getByRole("article")).toContainText("Involved entities");
  await page.screenshot({ path: info.outputPath("site-rule.png") });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Save checkpoint" }).click();
  await expect(page.locator("#storage-status")).toHaveText("Checkpoint saved.");
  await page.goto("/world.html?continue=1");
  await expect(page.locator("#status")).toHaveText("11 objects ready", { timeout: 45000 });
  await page.getByRole("button", { name: "Generation report" }).click();
  await expect(dialog).toContainText("Checkpoint readback");
  await expect(dialog.getByRole("button", { name: /Search trace/ })).toHaveCount(0);
  await expect(dialog.getByRole("region", { name: "Requirements", exact: true })).toContainText(
    "No admitted command",
  );
  await expect(dialog.getByRole("region", { name: "Entities", exact: true })).toContainText(
    "Table",
  );
});

test("phone views expose entity details, a return path and the keyboard-safe close control", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const dialog = await launch(page, "Beside the current");
  await dialog
    .getByRole("navigation")
    .getByRole("button", { name: /Entities/ })
    .click();
  await dialog.locator(".gx-list .gx-row").filter({ hasText: /House/ }).first().click();
  await expect(dialog.getByRole("article")).toContainText("site:House");
  await expect(dialog.getByRole("article")).toContainText("Requirements");
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("mobile.png") });
  await dialog.getByRole("button", { name: "Back to list" }).click();
  await expect(dialog.getByRole("searchbox")).toBeVisible();
  await dialog
    .getByRole("navigation")
    .getByRole("button", { name: /Search trace/ })
    .click();
  await dialog.getByRole("searchbox").fill("site:House");
  await dialog.locator(".gx-list .gx-row").first().click();
  await expect(dialog.getByRole("article")).toContainText("Provider offers");
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("trace-mobile.png") });
  expect(await siteDraws(page)).toBe(0);
  await page.setViewportSize({ width: 414, height: 844 });
  await dialog.getByRole("button", { name: "Close inspector" }).click();
  await expect(page.locator("#viewport")).toBeVisible();
  expect(await siteDraws(page)).toBeGreaterThan(0);
});

test("draft review does not allocate workers or report effects, and a stopped request cannot inherit evidence", async ({
  page,
}) => {
  await page.goto("/world.html");
  await page.getByText("Ready-made examples", { exact: true }).click();
  await page.getByRole("button", { name: "Two worktables", exact: true }).click();
  await expect(page.locator("#status")).toContainText("Two worktables ready");
  await page.getByRole("button", { name: "Inspect draft" }).click();
  const draft = page.getByRole("dialog", { name: "Draft inspector" });
  await expect(draft.getByRole("navigation")).toContainText("Applied rules0");
  await draft.getByRole("button", { name: /All rules/ }).click();
  await draft.getByRole("searchbox").fill("local:group.west");
  await expect(draft.getByRole("article")).toContainText("World.Generate.rules");
  expect(page.workers()).toHaveLength(0);
  await page.keyboard.press("Escape");
  await page.getByLabel("World type", { exact: true }).selectOption("terrain-portal");
  await page.locator("#portal-from-z").fill("6");
  await page.locator("#portal-to-z").fill("6");
  await page.locator("#portal-width").fill("2");
  await page.locator("#world-create").click();
  await expect(page.locator("#status")).toContainText("Could not generate");
  await page.getByRole("button", { name: "Generation report" }).click();
  const stopped = page.getByRole("dialog", { name: "Generation report" });
  await expect(stopped).toContainText("Stopped");
  await expect(stopped).toContainText("No completed report");
  await expect(stopped.getByRole("region", { name: "Entities", exact: true })).toContainText(
    "No published entities",
  );
  await expect(stopped.getByRole("navigation")).toContainText("Applied rules0");
  expect(page.workers()).toHaveLength(0);
});

for (const [example, measured] of [
  ["Through the rock", "clear width"],
  ["Upland traverse", "Measured relief"],
] as const) {
  test(
    "shows direct measurement without inventing rule effects for " + example,
    async ({ page }) => {
      const report = await launch(page, example);
      await expect(report.getByRole("region", { name: "Entities", exact: true })).toContainText(
        measured,
      );
      await expect(
        report.getByRole("region", { name: "Applied rules", exact: true }),
      ).toContainText("No rule effects recorded");
      await expect(
        report
          .getByRole("region", { name: "Requirements", exact: true })
          .locator(".gx-row")
          .first(),
      ).toBeVisible();
    },
  );
}
