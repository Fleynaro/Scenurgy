import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import type * as InlineFixture from "./director-scoped-defaults.fixture";
import {
  oldContext,
  scopedReply,
  scopeInstruction,
} from "../integration/generation/director-translation/scoped-contexts";
import { archive } from "./player-checkpoint";

test("ordinary text review discloses nested defaults and the exact hard exception before Save", async ({
  page,
}, info) => {
  test.skip(
    info.project.name === "chromium-production",
    "Portable input uses the dev module server.",
  );
  test.setTimeout(130_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  let body = scopedReply();
  const posts: string[] = [];
  await page.route("**/api/director/translate", async (route) => {
    if (route.request().method() === "HEAD") {
      await route.fulfill({ status: 204, headers: { "x-scenurgy-translation": "1" } });
      return;
    }
    posts.push(route.request().postData() ?? "");
    await route.fulfill({ status: 200, contentType: "application/json", body });
  });
  const action = (name: string) => page.getByRole("button", { name, exact: true });
  const status = page.getByRole("status", { name: "World status" });
  await page.goto("/world.html?type=site");
  const fixture =
    "/@fs/" + fileURLToPath(new URL("./director-scoped-defaults.fixture.ts", import.meta.url));
  const preset = await page.evaluate(async (source) => {
    const module = (await import(source)) as typeof InlineFixture;
    return module.scopedPreset();
  }, fixture);
  const review = async () => {
    await page.locator("#preset-file").setInputFiles({
      name: "exact-ward.json",
      mimeType: "application/json",
      buffer: Buffer.from(preset),
    });
    await expect(page.locator("#preset-status")).toHaveText("Preset loaded for review.", {
      timeout: 30_000,
    });
    const freeText = page.getByLabel("Additional requirements in your own words");
    if (!(await freeText.isVisible()))
      await page.getByText("Describe more requirements", { exact: true }).click();
    await freeText.fill(scopeInstruction);
    await expect(action("Generate world")).toBeDisabled();
    await action("Review interpretation").click();
  };
  await review();
  const panel = page.getByRole("region", { name: "Reviewed requirements" });
  await expect(panel).toContainText(
    "Scoped defaults · east · inherits ward · roles: lookout · Storeys = 3.000",
  );
  await expect(panel).toContainText("Explicit: gate: Storeys = 1.");
  await expect(panel).toContainText("From “" + scopeInstruction + "”");
  await expect(page.locator("#viewport")).toBeHidden();
  await panel.screenshot({ path: info.outputPath("scoped-default-review.png") });
  await action("Generate reviewed world").click();
  await expect(status).toHaveText("6 objects ready", { timeout: 65_000 });
  await action("Save checkpoint").click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  const saved = await archive(page);
  const snapshot = new Map(saved.entries).get(saved.slot.digest)?.checkpoint;
  expect(snapshot?.batches[0]?.events).toContainEqual(
    expect.objectContaining({
      kind: "Asset.Bind",
      binding: expect.objectContaining({
        owner: "site:gate",
        pose: expect.objectContaining({ position: [20.25, 0, 83.25] }),
      }),
    }),
  );
  await page.locator("#viewport").screenshot({ path: info.outputPath("scoped-default-built.png") });

  await action("Close world").click();
  body = scopedReply([{ ...oldContext, defaults: [{ op: "site:floors", value: 3 }] }]);
  await review();
  await expect(page.locator("#intent-status")).toContainText(
    "Interpretation rejected (InvalidRequirement) at /contexts/1/id.",
  );
  await expect(action("Generate reviewed world")).toBeHidden();
  expect(await archive(page)).toEqual(saved);
  expect(posts).toHaveLength(2);
  expect(posts[0]).toContain("2.0000");
});
