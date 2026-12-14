import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import type * as DirectorPrecisionFixture from "./director-precision.fixture";
import { archive } from "./player-checkpoint";

test("edits a beacon on a linked precise Director map without dropping its protected geometry", async ({
  page,
}, info) => {
  test.skip(
    info.project.name === "chromium-production",
    "The offline portable file fixture uses the development module server.",
  );
  test.setTimeout(120_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const action = (name: string) => page.getByRole("button", { name, exact: true });
  const status = page.getByRole("status", { name: "World status" });
  const fixture =
    "/@fs/" + fileURLToPath(new URL("./director-precision.fixture.ts", import.meta.url));
  await page.goto("/world.html?type=site");
  const preset = await page.evaluate(async (source) => {
    const module = (await import(source)) as typeof DirectorPrecisionFixture;
    return module.precisePreset();
  }, fixture);
  const loadAndPin = async (at: string) => {
    await page.locator("#preset-file").setInputFiles({
      name: "precision-director.json",
      mimeType: "application/json",
      buffer: Buffer.from(preset),
    });
    await expect(page.locator("#preset-status")).toHaveText("Preset loaded for review.", {
      timeout: 30000,
    });
    await action("Edit spatial sketch").click();
    await expect(status).toHaveText("Spatial sketch and linked requirements are both active.");
    await page.getByText("Linked requirements (4)", { exact: true }).click();
    await expect(page.locator(".linked-requirements")).toContainText("director.no-build");
    await expect(page.locator(".linked-requirements")).toContainText("director.housing-boundary");
    await expect(page.locator(".linked-requirements")).toContainText("21.375000000000000000001");
    await page.getByLabel("Selected object", { exact: true }).selectOption("beacon");
    await action("Place pin").click();
    await page.locator("#site-cell-" + at).click();
  };

  await loadAndPin("5-7");
  const draft = action("Build JSON draft");
  if (!(await draft.isVisible())) await page.getByText("Director JSON", { exact: true }).click();
  await draft.click();
  const editor = page.getByLabel("World.Generate JSON");
  await expect(editor).toBeEnabled();
  const raw = await editor.inputValue();
  expect(raw).toContain("21.375000000000000000001");
  expect(raw).toContain('"director.housing-boundary"');
  await action("Generate from JSON").click();
  await expect(status).toHaveText("3 objects ready", { timeout: 45_000 });
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await action("Save checkpoint").click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  const stored = await archive(page);
  const committed = new Map(stored.entries).get(stored.slot.digest)?.checkpoint;
  if (!committed) throw Error("Missing authored checkpoint");
  expect(committed.batches[0]?.events).toContainEqual(
    expect.objectContaining({
      kind: "Asset.Bind",
      binding: expect.objectContaining({
        owner: "site:beacon",
        pose: expect.objectContaining({ position: [22, 0, 30] }),
      }),
    }),
  );

  await action("Close world").click();
  await loadAndPin("3-5");
  await action("Generate world").click();
  await expect(status).toContainText("World generation stopped (RejectedAssignment)", {
    timeout: 45_000,
  });
  await expect(action("Replace checkpoint")).toBeHidden();
  expect(await archive(page)).toEqual(stored);
  await page.goto("/");
  await page.getByRole("link", { name: "Continue", exact: true }).click();
  await expect(status).toHaveAttribute("data-world-id", committed.head.world, { timeout: 45_000 });
  await expect(status).toHaveText("3 objects ready");
  await expect(status).toHaveAttribute("data-world-source", "restored");
  expect(await archive(page)).toEqual(stored);
  await page.screenshot({ path: info.outputPath("precise-director-saved-world.png") });
});
