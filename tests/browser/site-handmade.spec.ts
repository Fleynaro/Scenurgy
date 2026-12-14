import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { canonicalHash, canonicalJson, GenerationGateway } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import {
  cavernSitePack,
  districtSitePack,
  installSiteProviders,
  regionalSitePack,
  riparianSitePack,
  siteAuthority,
  siteDraft,
  traverseSitePack,
} from "@scenurgy/settlement-pack/specialists/input";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { siteVehicles } from "@scenurgy/vehicles-pack/site";
import { valley, valleySeed, valleyPlan } from "../integration/player/handmade-field";
import { archive } from "./player-checkpoint";

/** @param page - Ordinary fresh World, not an imported intent. Negative
 * space matters: the GUI must not quietly append a location or recipe.
 * @param info - Local artifacts only. @returns The editor's reviewed Director bytes. */
async function compose(page: Page, info: TestInfo) {
  await page.goto("/world.html?type=site");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const write = async (name: string, value: number) => {
    const input = field(name);
    await input.fill(String(value));
    await input.blur();
  };
  const place = (x: number, z: number) => page.locator("#site-cell-" + String(x) + "-" + String(z));
  const panel = (label: string) => page.getByText(label, { exact: true }).click();
  await expect(page.getByLabel("World composer tool")).toHaveValue("Standard");
  await expect(field("Default layer")).toHaveCount(0);
  await button("Start empty").click();
  await field("World seed").fill(valleySeed);
  await panel("Landscape & appearance");
  await write("Grid width (cells)", 27);
  await write("Cell size (m)", 3.73);
  await write("Relief (m)", 0.8);
  await write("Vegetation density (0–1)", 0.33);
  await write("Generated rivers", 0);
  await write("Generated lakes", 0);
  await write("Palette hue (°)", 79);
  await write("Era · traditional to advanced (0–1)", 0.24);
  await write("Finish · plain to ornate (0–1)", 0.57);
  await panel("Landscape & appearance");
  for (const zone of valley.zones) {
    await button("Draw region").click();
    await field("Shape name").fill(zone.id);
    for (const [x, z] of zone.vertices) await place(x, z).click({ position: { x: 2, y: 2 } });
    await button("Save shape").click();
  }
  await button("Forest").click();
  await write("Brush value", 0.43);
  await place(2, 2).click();
  await button("Stone").click();
  await write("Brush value", 0.61);
  await place(22, 2).click();
  await panel("Terrain features & groups");
  await field("Terrain kind").selectOption("river");
  await field("Feature name").fill("creek");
  await button("Add terrain feature").click();
  for (const zone of ["vale", "reach"]) {
    await field("Terrain region").selectOption(zone);
    await button("Flow through region").click();
  }
  await button("Require a bridge").click();
  await field("Terrain kind").selectOption("forest");
  await field("Feature name").fill("wood");
  await write("Patch area (cells)", 22);
  await field("Near another feature").selectOption("creek");
  await write("Maximum gap (cells)", 5);
  await button("Add terrain feature").click();
  await field("Terrain region").selectOption("vale");
  await button("Contain in region").click();

  for (const item of valley.items) {
    await field("Goal or object").selectOption(item.form);
    await field("New object name").fill(item.id);
    await field("Add within").selectOption("vale");
    await button("Add to sketch").click();
    await expect(field("Selected object")).toHaveValue(item.id);
    if ("amount" in item) {
      await write("Minimum", 2);
      await write("Maximum", 3);
      await button("Set group range").click();
    }
    for (const link of item.terrain) {
      await field("Named terrain").selectOption(link.feature);
      await field("Footprint distance").selectOption("near");
      await write("Distance in cells", link.distance);
      await button("Add terrain relation").click();
    }
  }
  await panel("Relationships (0)");
  await field("From object").selectOption("roofs");
  await field("Relationship").selectOption("connect");
  await field("To object").selectOption("grotto");
  await field("Crossing on this route").selectOption("creek");
  await button("Add relationship").click();
  await page.locator("#sketch").screenshot({ path: info.outputPath("valley-map.png") });
  await panel("Director JSON");
  await button("Build JSON draft").click();
  const input = field("World.Generate JSON");
  await expect(input).toBeEnabled();
  return input.inputValue();
}

test("the Standard map keeps hand-drawn terrain, home requirements and a route into a natural cave through a cold tab", async ({
  page,
  context,
}, info) => {
  test.setTimeout(180000);
  const errors: Error[] = [];
  page.on("pageerror", (e) => errors.push(e));
  const raw = await compose(page, info);
  const status = page.getByRole("status", { name: "World status" });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const kit = await installSiteProviders([
    siteVehicles,
    siteBuildings,
    regionalSitePack,
    riparianSitePack,
    traverseSitePack,
    cavernSitePack,
    districtSitePack,
  ]);
  // Read the address minted for the form. Only use it to bind the independent
  // reference intent; never write the expected command into the editor.
  const { world } = JSON.parse(raw) as { world: string };
  const contextId = allocatePlayerDraft(valleySeed, world.replace(/^player:world-/u, ""));
  const root = playerGenesis(contextId, kit.metadata.lock);
  const gateway = new GenerationGateway(kit.metadata, siteAuthority(root, kit));
  const reference = await gateway.admit(canonicalJson(siteDraft(root, valley)));
  const entered = await gateway.admit(raw);
  if (reference.kind !== "Admitted" || entered.kind !== "Admitted")
    throw Error("Expected full admitted site");
  expect(entered.ir).toEqual(reference.ir);
  expect(entered.hash).toBe(reference.hash);
  await button("Generate from JSON").click();
  await expect(status).toHaveText(/^[34] objects ready$/u, { timeout: 60000 });
  await expect(status).toHaveAttribute("data-request-hash", reference.hash);
  await expect(status).toHaveAttribute("data-world-id", world);
  await expect(status).toHaveAttribute("data-world-seed", valleySeed);
  await expect(status).toHaveAttribute("data-timeline", root.timeline);
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).toHaveAttribute("data-visual-ready", "true");
  await button("Save checkpoint").click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  const stored = await archive(page);
  expect(stored.entries).toHaveLength(1);
  const checkpoint = new Map(stored.entries).get(stored.slot.digest)?.checkpoint;
  if (!checkpoint) throw Error("No active checkpoint");
  expect(checkpoint.receipts).toHaveLength(1);
  expect(checkpoint.batches).toHaveLength(1);
  expect(checkpoint.batches[0]?.outcome.hash).toBe(reference.hash);
  expect(checkpoint.receipts[0]).toMatchObject({
    kind: "Committed",
    world,
    timeline: root.timeline,
    outcome: { hash: reference.hash, revision: 1 },
  });
  const journal = WorldJournal.recover(root, checkpoint);
  const { plan } = await restoreSite(journal, undefined, kit);
  // Independent native regression performs the walk on this exact cold plan.
  expect(await canonicalHash(plan)).toBe(valleyPlan);
  await button("Close world").click();
  await page.close();

  const fresh = await context.newPage();
  fresh.on("pageerror", (e) => errors.push(e));
  await fresh.goto("/");
  await fresh.getByRole("link", { name: "Continue" }).click();
  const cold = fresh.getByRole("status", { name: "World status" });
  await expect(cold).toHaveText(String(plan.placed.length) + " objects ready", { timeout: 60000 });
  await expect(cold).toHaveAttribute("data-world-id", world);
  await expect(cold).toHaveAttribute("data-world-seed", valleySeed);
  await expect(cold).toHaveAttribute("data-timeline", /.+/u);
  await expect(cold).not.toHaveAttribute("data-timeline", root.timeline);
  await expect(cold).toHaveAttribute("data-world-revision", "1");
  await expect(cold).toHaveAttribute("data-world-source", "restored");
  await expect(cold).toHaveAttribute("data-visual-ready", "true");
  await fresh.locator("#viewport").screenshot({ path: info.outputPath("valley-overview.png") });
  await fresh.getByRole("button", { name: "Walk on ground" }).click();
  await expect(cold).toHaveAttribute("data-view", "walking", { timeout: 35000 });
  await expect(cold).toHaveAttribute("data-collision-ready", "true");
  await expect(fresh.locator("#viewport")).toBeFocused();
  await fresh.locator("#viewport").screenshot({ path: info.outputPath("valley-ground.png") });
  expect(await archive(fresh)).toEqual(stored);
  await fresh.getByRole("button", { name: "Return to orbit" }).click();
  expect(errors).toEqual([]);
  await fresh.close();
});
