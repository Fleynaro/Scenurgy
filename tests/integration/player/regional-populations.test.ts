import { expect, it } from "vitest";
import { canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import type { SiteSketch, SketchItem, SketchZone } from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { promptWorld } from "../../../apps/client/player/prompt-world";

/** Unequal gross boundaries at a noninteger metric pitch distinguish a
 * separate density in each region from one amount repeated everywhere. */
const sketch: SiteSketch = {
  size: 24,
  cellSize: 4.25,
  relief: 0,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  style: { period: 0.31, richness: 0.37, hue: 187 },
  links: [],
  samples: [{ at: [12, 8], layer: "forest", value: 0.83 }],
  items: [{ id: "buoy", form: "light", pin: [12, 10] }],
  zones: [
    {
      id: "weir",
      vertices: [
        [2, 2],
        [11, 2],
        [11, 12],
        [2, 12],
      ],
    },
    {
      id: "limeyard",
      vertices: [
        [14, 2],
        [22, 2],
        [22, 22],
        [14, 22],
      ],
    },
  ],
};
const ranges = [10.1, 12.6] as const;
const scopeIds = (sketch.zones ?? []).map(({ id }) => id);

/** @param zones - Explicit local scopes from Site authoring. @returns The manually
 * repeated input which already works in the normal gateway, without explicit members. */
function grouped(zones: readonly SketchZone[]): readonly SketchItem[] {
  return zones.map(({ id }, i) => ({
    id: "work-" + String(i + 1),
    form: "work",
    density: ranges,
    zones: [id],
  }));
}

it("the installed Standard computes the work populations separately, not at their intersection", async () => {
  const stop = new AbortController().signal,
    kit = await bundledSite(),
    host = await installedWorldGeneration(),
    seed = parseWorldSeed(529167),
    id = "1de7ce91-5ec8-46c1-9614-a0b0f6a8a057";
  const fields = (items: readonly SketchItem[]) =>
    new Map([["sketch", canonicalJson({ ...sketch, items })]]);
  const manuallyScoped = await site.author(
    seed,
    id,
    fields([...sketch.items, ...grouped(sketch.zones ?? [])]),
  );
  const root = await site.genesis(manuallyScoped);
  const ordinary = new WorldJournal(root);
  expect(await host.handle(ordinary, manuallyScoped.command, stop)).toMatchObject({
    kind: "Committed",
  });
  const original = ordinary.captureRootCheckpoint();
  const before = await restoreSite(
    WorldJournal.recover(root, structuredClone(original)),
    undefined,
    kit,
  );
  expect(before.request.populations?.map(({ role, ids }) => [role, ids.length])).toEqual([
    ["work-1", 2],
    ["work-2", 3],
  ]);
  expect(before.plan.placed).toHaveLength(11);
  expect(before.plan.tiles[8 * sketch.size + 12]?.vegetation).toBe(0.83);

  // The nearest existing shorthand changes the meaning: zones is an
  // intersection, not one separately populated region for every ID.
  const { items, ...land } = sketch;
  const prompt = async (candidate: object) => {
    const offer = await promptWorld(
      "Put 10.1–12.6 workstations per hectare in each of Weir and Limeyard. Don't choose exact plots or a number of workstations yet.",
      seed,
      "selected",
      [site],
      site,
      {
        translate: () =>
          Promise.resolve(
            canonicalJson({
              kind: "form",
              type: "site",
              assumptions: [],
              values: { sketch: { ...land, items: [...items, candidate] } },
            }),
          ),
      },
      stop,
    );
    if (offer.kind !== "offer") throw Error("Expected ordinary selected form");
    return offer;
  };
  const intersect = await prompt({ form: "work", id: "work", density: ranges, zones: scopeIds });
  const wrong = new WorldJournal(await site.genesis(intersect.request));
  expect(await host.handle(wrong, intersect.request.command, stop)).toMatchObject({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(wrong.head().revision).toBe(0);

  const compact = await prompt({ form: "work", id: "work", density: ranges, eachZone: scopeIds });
  expect(compact.request.ir?.entities.map(({ id }) => id)).toEqual(["buoy", "work-1", "work-2"]);
  expect(compact.request.ir?.entities.every(({ id }) => !id.includes("member"))).toBe(true);
  expect(
    compact.request.ir?.constraints.filter(
      (c) => c.expression.kind === "call" && c.expression.op === "site:at",
    ),
  ).toHaveLength(1);
  const restored = new WorldJournal(await site.genesis(compact.request));
  expect(await host.handle(restored, compact.request.command, stop)).toMatchObject({
    kind: "Committed",
  });
  const after = await restoreSite(restored, undefined, kit);
  expect(after.request).toEqual(before.request);
  expect(after.plan).toEqual(before.plan);
  // Drawing two different areas, rather than choosing a number, determines
  // the population. Independently shrink the east rectangle to 96 cells
  // without changing one density or expanding members in the request.
  if (!compact.values) throw Error("Missing editable regional offer");
  const sameDrawing = JSON.parse(compact.values.get("sketch") ?? "{}") as SiteSketch;
  const shrunk = await site.author(
    seed,
    id,
    new Map([
      [
        "sketch",
        canonicalJson({
          ...sameDrawing,
          zones: sameDrawing.zones?.map(({ id, vertices }) => ({
            id,
            vertices: id === "limeyard" ? vertices.map(([x, z]) => [x, Math.min(z, 14)]) : vertices,
          })),
        }),
      ],
    ]),
  );
  const edited = new WorldJournal(await site.genesis(shrunk));
  expect(await host.handle(edited, shrunk.command, stop)).toMatchObject({ kind: "Committed" });
  expect(
    (await restoreSite(edited, undefined, kit)).request.populations?.map(({ ids }) => ids.length),
  ).toEqual([2, 2]);

  const reordered = await prompt({
    form: "work",
    id: "work",
    density: ranges,
    eachZone: [...scopeIds].reverse(),
  });
  expect(reordered.values?.get("sketch")).toBe(compact.values.get("sketch"));
  for (const eachZone of [[], ["weir", "weir"], ["weir", "unmapped"]])
    await expect(
      prompt({ form: "work", id: "work", density: ranges, eachZone }),
    ).rejects.toMatchObject({ code: "InvalidRequirement", path: "/items/1/eachZone" });
  await expect(
    prompt({
      form: "work",
      density: ranges,
      eachZone: Array.from({ length: 17 }, (_, index) => "zone" + String(index)),
    }),
  ).rejects.toMatchObject({ code: "BudgetExceeded", path: "/items/1/eachZone" });
  for (const conflict of [
    { count: 2 },
    { zones: ["weir"] },
    { pin: [4, 4] },
    { include: ["buoy"] },
  ])
    await expect(
      prompt({ form: "work", density: ranges, eachZone: scopeIds, ...conflict }),
    ).rejects.toMatchObject({ code: "InvalidRequirement", path: "/items/1/eachZone" });
  await expect(prompt({ form: "work", eachZone: scopeIds })).rejects.toMatchObject({
    code: "InvalidRequirement",
    path: "/items/1/eachZone",
  });
  expect(ordinary.captureRootCheckpoint()).toEqual(original);
}, 20_000);
