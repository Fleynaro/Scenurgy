import { expect, test } from "@playwright/test";
import type { GenerationDraft } from "@scenurgy/contracts";

test("explicit flight review uses Director JSON without changing the G stream or World revision", async ({
  page,
}) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  // Only choose a non-fullscreen presentation for deterministic browser
  // focus. The Composer, flight controls, journals and compute are real.
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "hardwareConcurrency", { get: () => 2 });
    Object.defineProperty(Document.prototype, "fullscreenEnabled", { get: () => false });
  });
  await page.goto("/world.html?type=site");
  const tools = page.getByLabel("World composer tool");
  await tools.selectOption({ label: "Reviewed regional expansion" });
  await page.getByLabel("World seed").fill("472913");
  await page.getByRole("button", { name: "Start empty" }).click();
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  const json = page.getByLabel("World.Generate JSON");
  await expect(json).toBeEnabled();
  const initial = JSON.parse(await json.inputValue()) as GenerationDraft;
  const base: GenerationDraft = {
    ...initial,
    scope: { ...initial.scope, min: [0, -64, 0], max: [108, 256, 108] },
    constraints: [
      ...initial.constraints.filter(({ id }) => id === "ground"),
      { id: "spacing", op: "site:resolution", args: [4.5] },
      { id: "land", op: "site:land", args: [0.53, 0, 0, 0] },
      { id: "style", op: "site:palette", args: [0.27, 0.45, 48] },
    ],
  };
  await json.fill(
    JSON.stringify({
      ...base,
      commandId: initial.commandId,
      shapes: {
        ...base.shapes,
        region: {
          kind: "volume",
          min: [4_615_146, -64, -6_192_054],
          max: [4_615_290, 256, -6_191_910],
        },
      },
      constraints: [
        ...base.constraints,
        {
          id: "continue.housing",
          op: "continuation:region",
          args: [{ shape: "region" }, "built:Housing", 2, 2, 1, 2, 2500],
        },
      ],
    }),
  );
  await page.getByRole("button", { name: "Generate from JSON" }).click();
  const world = page.getByRole("status", { name: "World status" });
  await expect(world).toHaveAttribute("data-world-revision", "1", { timeout: 60_000 });
  await page.getByRole("button", { name: "Free flight" }).click();
  const action = page.getByRole("button", { name: "Review next region" });
  const result = page.getByRole("status", { name: "Regional review" });
  const terrain = page.getByRole("button", { name: "Extend terrain" });
  await expect(action).toBeVisible();
  await expect(terrain).toHaveAttribute("data-expansion", "off");

  // Delay delivery of the *real* lazy module, never substitute a worker or
  // a UI reply. The same probe works for dev source and the production chunk.
  const moduleName = /\/flight-region-review(?:[.-]|$)/u;
  let release: () => void = () => {};
  const paused = new Promise<void>((resume) => {
    release = resume;
  });
  await page.route(moduleName, async (route) => {
    await paused;
    await route.continue();
  });
  const fetching = page.waitForRequest(moduleName);
  try {
    await action.click();
    await fetching;
    await page.getByRole("button", { name: "Cancel regional review" }).click();
    await expect(result).toHaveText("Regional review cancelled. Nothing was built.");
  } finally {
    release();
  }
  await page.unroute(moduleName);
  await action.click();
  // The verified authoring charter exists, but is far from the initial
  // real camera. Native positive qualification is measured separately.
  await expect(result).toHaveText(/outside the saved continuation scope.*Nothing was built/u);
  await expect(terrain).toHaveAttribute("data-expansion", "off");
  await page.keyboard.press("g");
  await expect(terrain).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("g");
  await expect(terrain).toHaveAttribute("data-expansion", "off");
  await page.getByRole("button", { name: "Exit flight" }).click();
  await expect(world).toHaveAttribute("data-world-revision", "1");
  await expect(page.getByRole("button", { name: "Free flight" })).toBeFocused();
});
