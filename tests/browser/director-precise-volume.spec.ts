import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import type * as VolumeReply from "./director-precise-volume.fixture";
import {
  preciseMetres,
  volumeInstruction,
} from "../integration/player/director-precise-volume-input";
import { archive } from "./player-checkpoint";

test("edits the Standard map after a text review of exact population bounds and two signed districts", async ({
  page,
}, info) => {
  test.skip(
    info.project.name === "chromium-production",
    "Mock response assembly uses the dev module server.",
  );
  test.setTimeout(140_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const fixture =
    "/@fs/" + fileURLToPath(new URL("./director-precise-volume.fixture.ts", import.meta.url));
  let reply = "";
  const posts: string[] = [];
  await page.route("**/api/director/translate", async (route) => {
    if (route.request().method() === "HEAD") {
      await route.fulfill({ status: 204, headers: { "x-scenurgy-translation": "1" } });
      return;
    }
    posts.push(route.request().postData() ?? "");
    await route.fulfill({ status: 200, contentType: "application/json", body: reply });
  });
  await page.goto("/world.html?type=site");
  const mock = await page.evaluate(async (source) => {
    const module = (await import(source)) as typeof VolumeReply;
    return module.standardVolumeReply();
  }, fixture);
  reply = mock.reply;
  const action = (name: string) => page.getByRole("button", { name, exact: true });
  const status = page.getByRole("status", { name: "World status" });
  await expect(page.getByLabel("World composer tool")).toHaveValue("Standard");
  await page.getByLabel("World seed").fill(mock.seed);

  const editPin = async (pin: string, proof = false) => {
    const prompt = page.getByLabel("Describe your world");
    if (!(await prompt.isVisible()))
      await page.getByText("Create from a prompt", { exact: true }).click();
    await page.getByLabel("Prompt scope").selectOption("director");
    await prompt.fill(volumeInstruction);
    await action("Review world").click();
    await expect(page.getByRole("region", { name: "Proposed world" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.locator("#viewport")).toBeHidden();
    await action("Edit Director JSON").click();
    await action("Edit spatial sketch").click();
    await expect(status).toHaveText("Spatial sketch and linked requirements are both active.");
    const retained = page.locator(".linked-requirements");
    await retained.locator("summary").click();
    await expect(retained).toContainText(preciseMetres);
    await expect(retained).toContainText("survey.lookouts");
    await expect(page.getByRole("grid", { name: "Site grid" })).toHaveAttribute(
      "aria-rowcount",
      "19",
    );
    await page.getByLabel("Selected object", { exact: true }).selectOption("gatehouse");
    await action("Place pin").click();
    await page.locator("#site-cell-" + pin).click();
    if (proof) await retained.screenshot({ path: info.outputPath("linked-survey-volumes.png") });
  };

  await editPin("7-6", true);
  const build = action("Build JSON draft");
  if (!(await build.isVisible())) await page.getByText("Director JSON", { exact: true }).click();
  await build.click();
  const json = page.getByLabel("World.Generate JSON");
  await expect(json).toBeEnabled();
  expect(await json.inputValue()).toContain(preciseMetres);
  await action("Generate from JSON").click();
  await expect(status).toHaveAttribute("data-world-revision", "1", { timeout: 70_000 });
  await expect(status).toContainText("4 plots planned beyond the map");
  await action("Save checkpoint").click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  const saved = await archive(page);
  const checkpoint = new Map(saved.entries).get(saved.slot.digest)?.checkpoint;
  if (!checkpoint) throw Error("Expected signed survey saved to local archive");
  expect(checkpoint.batches[0]?.events).toContainEqual(
    expect.objectContaining({
      kind: "Asset.Bind",
      binding: expect.objectContaining({
        owner: "site:gatehouse",
        pose: expect.objectContaining({ position: [28.5, 0, 24.7] }),
      }),
    }),
  );
  await page.locator("#viewport").screenshot({ path: info.outputPath("bounded-populations.png") });

  await action("Close world").click();
  await editPin("13-5");
  await action("Generate world").click();
  await expect(status).toContainText("World generation stopped (RejectedAssignment)", {
    timeout: 45_000,
  });
  await expect(action("Replace checkpoint")).toBeHidden();
  expect(await archive(page)).toEqual(saved);
  expect(posts).toHaveLength(2);
  expect(posts[0]).toContain('"regional:frontage"');
});
