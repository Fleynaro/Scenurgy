import { expect, test, type Locator } from "@playwright/test";
import { archive } from "./player-checkpoint";
import type { GenerationDraft } from "@scenurgy/contracts";
import { sidewalkFenceCatalog } from "../../apps/client/composition/site/sidewalk-fixtures.edition";

const click = (locator: Locator) =>
  locator.evaluate((node) => {
    if (!(node instanceof HTMLElement)) throw Error("Expected a Player control");
    node.click();
  });

test("reviews, publishes and reopens a mixed public band from an exact imported Composer survey", async ({
  page,
}, info) => {
  test.setTimeout(160_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/world.html?type=site");
  const status = page.getByRole("status", { name: "World status" });
  await expect(page.locator(".world-amendment")).toHaveCount(0);
  await click(page.locator("#preset-tools > summary"));
  await expect(page.locator("#preset-file")).toBeVisible();
  await page
    .locator("#preset-file")
    .setInputFiles("apps/client/player/examples/roadside-survey.json");
  await expect(page.locator("#preset-status")).toHaveText("Preset loaded for review.", {
    timeout: 45_000,
  });
  await click(page.getByRole("button", { name: "Generate world", exact: true }));
  await expect(status).toHaveAttribute("data-world-revision", "1", { timeout: 65_000 });
  await expect(status).toHaveAttribute("data-visual-ready", "true");

  const panel = page.locator(".world-amendment", { hasText: "Populate a signed public interval" });
  await click(panel.locator("summary"));
  const director = page.getByLabel("Director public-space JSON", { exact: true });
  const profile = page.getByLabel("Dry verge profile JSON", { exact: true });
  const draft = JSON.parse(await director.inputValue()) as GenerationDraft;
  expect(draft.catalog).toBe(sidewalkFenceCatalog);
  expect(draft.expectedRevision).toBe(1);
  const raw = {
    ...draft,
    scope: { ...draft.scope, min: [-436.5, -5, -213.75], max: [-354.75, 13, -167.25] },
    entities: [
      { id: "rest-banks", type: "street-fixtures:WaitingPlace", reuse: "new" },
      { id: "planted-edge", type: "street-fixtures:PlantingBed", reuse: "new" },
      { id: "orientation", type: "street-fixtures:DirectionPost", reuse: "new" },
      { id: "entry-gap", type: "fence-access:PedestrianOpening", reuse: "new" },
    ],
    constraints: [{ id: "seats", op: "site:count", args: [{ ref: "rest-banks" }, 1, 1] }],
  };
  const typed = JSON.stringify(raw, null, 2);
  await director.fill(typed);
  await profile.fill(
    JSON.stringify(
      {
        sides: ["positive"],
        headroomMm: 2200,
        edgeInsetMm: 20,
        verge: { widthMm: 1740, gapMm: 20 },
      },
      null,
      2,
    ),
  );
  const review = page.getByRole("button", { name: "Review public space", exact: true });
  const apply = page.getByRole("button", { name: "Apply reviewed public space", exact: true });
  const detail = page.getByRole("status", { name: "Public space status" });

  await director.fill(
    JSON.stringify({ ...raw, scope: { ...raw.scope, max: [-428.5, 13, -167.25] } }),
  );
  await click(review);
  await expect(detail).toContainText("No changes made.", { timeout: 28_000 });
  await expect(apply).toBeHidden();
  await expect(status).toHaveAttribute("data-world-revision", "1");

  await director.fill(typed);
  await click(review);
  await expect(detail).toContainText("both sidewalks verified", { timeout: 30_000 });
  await expect(apply).toBeVisible();
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(panel.locator("pre")).toContainText("Director draft (read-only provenance)");
  await expect(panel.locator("pre")).toContainText("Exact measured World.Generate to publish");
  await expect(panel.locator("pre")).toContainText("sidewalkfixtures:occupyVerge");
  await panel.screenshot({
    path: info.outputPath("public-space-review.png"),
    timeout: 12_000,
    animations: "disabled",
  });

  await click(apply);
  await expect(status).toHaveAttribute("data-world-revision", "2", { timeout: 50_000 });
  await expect(status).toHaveAttribute("data-world-source", "amended");
  await expect(status).toHaveAttribute("data-companion-owners", "4");
  await expect(panel).toHaveCount(0);
  await click(page.getByRole("button", { name: "Save checkpoint", exact: true }));
  await expect(page.getByText("Checkpoint saved.", { exact: true })).toBeVisible();
  const saved = await archive(page);
  const state = new Map(saved.entries).get(saved.slot.digest)?.checkpoint;
  expect(state?.head.revision).toBe(2);
  expect(state?.head.catalog).toBe(sidewalkFenceCatalog);
  expect(state?.batches[1]?.events.map(({ kind }) => kind)).toEqual(
    Array.from({ length: 4 }).flatMap(() => ["Entity.Genesis", "Asset.Bind"]),
  );

  expect(
    state?.batches[1]?.events
      .flatMap((event) => (event.kind === "Asset.Bind" ? [event.binding.recipe.outputType] : []))
      .sort(),
  ).toEqual([
    "fence-access:GatedFence",
    "street-fixtures:DirectionPost",
    "street-fixtures:Planter",
    "street-fixtures:WaitingSeats",
  ]);
  await page.goto("/");
  await click(page.getByRole("link", { name: "Continue", exact: true }));
  await expect(status).toHaveAttribute("data-world-source", "restored", { timeout: 45_000 });
  await expect(status).toHaveAttribute("data-world-revision", "2");
  await expect(status).toHaveAttribute("data-companion-owners", "4");
  await expect(status).toContainText("4 verified placed objects in signed pages.");
  await expect(page.locator(".world-amendment")).toHaveCount(0);
  expect((await archive(page)).slot.digest).toBe(saved.slot.digest);
  await page.screenshot({
    path: info.outputPath("public-space-continue.png"),
    timeout: 12_000,
    animations: "disabled",
  });
  await click(page.getByRole("button", { name: "Close world", exact: true }));
  await expect.poll(() => page.workers().length).toBe(0);
});
