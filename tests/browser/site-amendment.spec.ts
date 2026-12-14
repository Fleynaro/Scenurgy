import { test, expect } from "@playwright/test";
import { archive } from "./player-checkpoint";

test("reviews successive connected parcels and reopens the same checkpoint with all owners", async ({
  page,
  context,
}, info) => {
  test.setTimeout(150000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const status = page.getByRole("status", { name: "World status" });
  const saved = page.getByRole("status", { name: "Checkpoint status" });
  await page.goto("/world.html?type=site");
  await button("Start empty").click();
  await field("World seed").fill("723047");
  const settings = page.getByText("Landscape & appearance", { exact: true });
  await settings.click();
  for (const [label, value] of [
    ["Grid width (cells)", "19"],
    ["Cell size (m)", "3"],
    ["Relief (m)", "0"],
    ["Vegetation density (0–1)", "0"],
  ] as const) {
    const input = field(label);
    await input.fill(value);
    await input.blur();
  }
  await settings.click();
  await field("Goal or object").selectOption("house");
  await field("New object name").fill("parcel");
  await button("Add to sketch").click();
  await button("Place pin").click();
  await page.locator("#site-cell-4-12").click();
  await button("Generate world").click();
  await expect(status).toHaveText("1 object ready", { timeout: 45000 });
  const world = await status.getAttribute("data-world-id"),
    root = await status.getAttribute("data-timeline");
  if (!world || !root) throw Error("Missing player root");
  await button("Save checkpoint").click();
  await expect(saved).toHaveText("Checkpoint saved.");
  const prior = await archive(page);
  await page.getByText("Add a connected parcel", { exact: true }).click();
  await field("New parcel").selectOption("site:House");
  await field("Connect to").selectOption("site:parcel");
  await field("Parcel X").fill("13");
  await field("Parcel Z").fill("5");
  await button("Review addition").click();
  const apply = button("Apply reviewed addition");
  await expect(apply).toBeVisible();
  // Any edit retires the previous approval. No new worker is launched by review.
  await field("Parcel X").fill("14");
  await expect(apply).toBeHidden();
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await button("Review addition").click();
  await expect(apply).toBeVisible();
  await expect(page.locator(".world-amendment pre")).toContainText('"site:connect"');
  const proposal = JSON.parse(await page.locator(".world-amendment pre").innerText()) as {
    commandId: string;
  };
  await apply.click();
  await expect(status).toHaveAttribute("data-world-source", "amended", { timeout: 45000 });
  await expect(status).toHaveText("2 objects ready");
  await expect(status).toHaveAttribute("data-visual-ready", "true");
  await expect(status).toHaveAttribute("data-world-id", world);
  await expect(status).toHaveAttribute("data-timeline", root);
  await expect(status).toHaveAttribute("data-world-revision", "2");
  await expect(button("Free flight")).toBeVisible();
  const hash = await status.getAttribute("data-request-hash");
  await field("Camera target").selectOption("parcel.new1");
  await expect(status).toHaveAttribute("data-focus-target", "parcel.new1");
  await expect(button("Generation report")).toBeVisible();
  const panel = page.locator(".world-amendment");
  await expect(panel).toHaveCount(1);
  await panel.locator("summary").click();
  await expect(apply).toBeHidden();
  await field("New parcel").selectOption("site:House");
  await field("Connect to").selectOption("site:parcel.new1");
  await field("Parcel X").fill("6");
  await field("Parcel Z").fill("3");
  await button("Review addition").click();
  await expect(apply).toBeVisible();
  const next = JSON.parse(await panel.locator("pre").innerText()) as { commandId: string };
  expect(next.commandId).not.toBe(proposal.commandId);
  await apply.click();
  await expect(status).toHaveText("3 objects ready", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-world-revision", "3");
  await expect(status).toHaveAttribute("data-world-id", world);
  await expect(status).toHaveAttribute("data-timeline", root);
  const nextHash = await status.getAttribute("data-request-hash");
  const targets = await field("Camera target").locator("option").allTextContents();
  expect(await archive(page)).toEqual(prior);
  await button("Replace checkpoint").click();
  await expect(saved).toHaveText("Checkpoint saved.");
  const current = await archive(page),
    records = new Map(current.entries);
  expect(records.get(prior.slot.digest)).toEqual(new Map(prior.entries).get(prior.slot.digest));
  const checkpoint = records.get(current.slot.digest)?.checkpoint;
  expect(checkpoint?.head).toMatchObject({ world, timeline: root, revision: 3, commandCursor: 3 });
  expect(checkpoint?.receipts[1]).toMatchObject({
    kind: "Committed",
    outcome: {
      hash,
      commandId: proposal.commandId,
      bindings: { kept: "site:parcel", parcel: "site:parcel.new1" },
    },
  });
  expect(
    checkpoint?.batches[1]?.events
      .filter((e) => e.kind === "Asset.Bind")
      .map((e) => e.binding.owner),
  ).toEqual(["site:parcel.new1"]);
  expect(checkpoint?.receipts[2]).toMatchObject({
    kind: "Committed",
    outcome: {
      hash: nextHash,
      commandId: next.commandId,
      bindings: { kept: "site:parcel.new1", parcel: "site:parcel.new2" },
    },
  });
  expect(
    checkpoint?.batches[2]?.events
      .filter((e) => e.kind === "Asset.Bind")
      .map((e) => e.binding.owner),
  ).toEqual(["site:parcel.new2"]);
  // The authored type is not the construction key. Read the concrete forms independently
  // from the actual published recipes, including providers in separate asset packs.
  const caption = (id: string, location: string) => {
    const event = checkpoint?.batches
      .flatMap((b) => b.events)
      .find((e) => e.kind === "Asset.Bind" && e.binding.owner === "site:" + id);
    if (!event || event.kind !== "Asset.Bind") throw Error("Missing binding for " + id);
    const construction = event.binding.recipe.construction;
    if (!("form" in construction) || typeof construction.form !== "string" || !construction.form)
      throw Error("Missing committed form");
    return id + " · " + construction.form + " (" + location + ")";
  };
  expect(targets).toEqual([
    "Whole site",
    caption("parcel", "4, 12"),
    caption("parcel.new1", "14, 5"),
    caption("parcel.new2", "6, 3"),
  ]);
  await button("Close world").click();
  await page.close();
  const cold = await context.newPage();
  await cold.goto("/");
  await cold.getByRole("link", { name: "Continue" }).click();
  const resumed = cold.getByRole("status", { name: "World status" });
  await expect(resumed).toHaveText("3 objects ready", { timeout: 45000 });
  await expect(resumed).toHaveAttribute("data-world-id", world);
  await expect(resumed).toHaveAttribute("data-world-source", "restored");
  await expect(resumed).toHaveAttribute("data-world-revision", "3");
  await expect(resumed).not.toHaveAttribute("data-timeline", root);
  await expect(cold.locator(".world-amendment")).toHaveCount(0);
  await expect(cold.getByLabel("Camera target").locator("option")).toHaveText(targets);
  const photo = await cold
    .locator("#viewport")
    .screenshot({ path: info.outputPath("connected-parcels.png") });
  expect(photo.byteLength).toBeGreaterThan(4000);
  expect(await archive(cold)).toEqual(current);
  await cold.close();
});
