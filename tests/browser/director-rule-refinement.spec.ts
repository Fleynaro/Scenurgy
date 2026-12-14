import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import type * as DirectorPrecisionFixture from "./director-precision.fixture";
import { archive } from "./player-checkpoint";
import {
  conflictInstruction,
  workInstruction,
  workInterpretation,
} from "../integration/player/director-rule-input";

test("retains an exact Director map and paint while text adds a rule over the inferred work seat", async ({
  page,
}, info) => {
  test.skip(
    info.project.name === "chromium-production",
    "The offline portable file fixture uses the development module server.",
  );
  test.setTimeout(120_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const body: string[] = [];
  let conflict = false;
  await page.route("**/api/director/translate", async (route) => {
    if (route.request().method() === "HEAD") {
      await route.fulfill({ status: 204, headers: { "x-scenurgy-translation": "1" } });
      return;
    }
    body.push(route.request().postData() ?? "");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(workInterpretation(conflict)),
    });
  });
  const action = (name: string) => page.getByRole("button", { name, exact: true });
  const status = page.getByRole("status", { name: "World status" });
  const fixture =
    "/@fs/" + fileURLToPath(new URL("./director-precision.fixture.ts", import.meta.url));
  await page.goto("/world.html?type=site");
  const preset = await page.evaluate(async (source) => {
    const module = (await import(source)) as typeof DirectorPrecisionFixture;
    return module.precisePreset();
  }, fixture);
  const load = async () => {
    await page.locator("#preset-file").setInputFiles({
      name: "existing-precise-map.json",
      mimeType: "application/json",
      buffer: Buffer.from(preset),
    });
    await expect(page.locator("#preset-status")).toHaveText("Preset loaded for review.", {
      timeout: 30000,
    });
    await action("Edit spatial sketch").click();
    await expect(status).toHaveText("Spatial sketch and linked requirements are both active.");
    await action("Forest").click();
    await page.locator("#site-cell-2-16").click();
  };
  const review = async (instruction: string) => {
    await page.getByText("Describe more requirements", { exact: true }).click();
    await page.getByLabel("Additional requirements in your own words").fill(instruction);
    await expect(action("Generate world")).toBeDisabled();
    await action("Review interpretation").click();
    const panel = page.getByRole("region", { name: "Reviewed requirements" });
    await expect(panel).toContainText("Local rule · local:refineSeat");
    await expect(panel).toContainText("From “" + instruction + "”");
    await panel.getByText("Inspect /rules/0", { exact: true }).click();
    await expect(panel).toContainText('"via":"site:servedBy"');
  };

  await load();
  await review(workInstruction);
  expect(body[0]).toContain("21.375000000000000000001");
  expect(body[0]).toContain("site:paint.forest");
  expect(body[0]).not.toMatch(/player:world-|player:root-/);
  await expect(page.locator("#viewport")).toBeHidden();
  await page.locator("#text-tools").screenshot({ path: info.outputPath("typed-rule-review.png") });
  await action("Edit interpreted JSON").click();
  await action("Edit spatial sketch").click();
  await expect(status).toHaveText("Spatial sketch and linked requirements are both active.");
  // Return to the real map after review and paint a second independent cell.
  await action("Forest").click();
  await page.locator("#site-cell-3-16").click();
  const draft = action("Build JSON draft");
  if (!(await draft.isVisible())) await page.getByText("Director JSON", { exact: true }).click();
  await draft.click();
  const json = page.getByLabel("World.Generate JSON");
  await expect(json).toBeEnabled();
  const exact = await json.inputValue();
  expect(exact).toContain("21.375000000000000000001");
  expect(exact).toContain('"local:refineSeat"');
  expect(exact).toContain("[3,16,1]");
  await info.attach("rebound-workspace", { body: exact, contentType: "application/json" });
  await action("Generate from JSON").click();
  await expect(status).toHaveText("5 objects ready", { timeout: 70_000 });
  await action("Save checkpoint").click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  const saved = await archive(page);
  const checked = new Map(saved.entries).get(saved.slot.digest)?.checkpoint;
  if (!checked) throw Error("Expected saved verified rule result");
  expect(checked.head.revision).toBe(1);
  expect(checked.batches[0]?.outcome.bindings).toHaveProperty("workstation");
  await page
    .locator("#viewport")
    .screenshot({ path: info.outputPath("precise-map-with-workspace.png") });

  // The controlled interpreter can propose a well-typed but physically contradictory
  // rule. It cannot suppress the old exclusion or replace the previous saved World.
  await action("Close world").click();
  await page.goto("/world.html?type=site");
  await load();
  conflict = true;
  await review(conflictInstruction);
  await action("Generate reviewed world").click();
  await expect(status).toContainText("World generation stopped (RejectedAssignment)", {
    timeout: 45000,
  });
  await expect(action("Replace checkpoint")).toBeHidden();
  expect(await archive(page)).toEqual(saved);
  expect(body).toHaveLength(2);
});
