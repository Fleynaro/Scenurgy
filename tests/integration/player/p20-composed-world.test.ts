import { expect, it } from "vitest";
import { author, canonicalJson, parseWorldSeed, type GenerationDraft } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import { buildSiteGeometry, type SiteSketch } from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";

async function generate(seed: number) {
  const run = allocatePlayerDraft(parseWorldSeed(seed), "ada02566-57a7-4150-8043-658c99aa7942");
  const kit = await bundledSite();
  const { capability, genesis } = await resolvePlayerCatalog(kit.metadata.lock, run);
  const sketch: SiteSketch = {
    size: 37,
    cellSize: 4,
    relief: 4.6,
    vegetation: 0.29,
    rivers: 0,
    lakes: 0,
    samples: [],
    style: { period: 0.36, richness: 0.63, hue: 118 },
    items: [
      { id: "hall", form: "rooms:Interior", floors: 2, region: [3, 4, 16, 27] },
      { id: "desk", form: "furnish:WritingDesk" },
      { id: "seat", form: "furnish:SpindleChair" },
      { id: "case", form: "props:TravelChest" },
      { id: "deep", form: "rift:NarrowDescent", region: [20, 3, 35, 17] },
      { id: "light", form: "light", pin: [8, 30] },
      { id: "fence", form: "street-fixtures:Fence", pin: [11, 30] },
    ],
    links: [],
    courses: [
      {
        id: "spine",
        layer: "road",
        vertices: [
          [2, 29],
          [35, 29],
        ],
      },
    ],
    frontages: [
      {
        id: "yard",
        type: "built:Housing",
        min: [40, 13],
        end: [69, 35],
        count: [2, 3],
        floors: [2, 3],
        style: { period: 0.71, richness: 0.64, hue: 182 },
      },
    ],
  };
  const source = await capability.author(
    run.seed,
    "ada02566-57a7-4150-8043-658c99aa7942",
    new Map([["sketch", canonicalJson(sketch)]]),
  );
  const draft = JSON.parse(source.command) as GenerationDraft;
  const wire = {
    ...draft,
    constraints: [
      ...draft.constraints,
      author.require("use", "site:servedBy", author.ref("hall"), author.ref("desk")),
      author.require("seat", "site:servedBy", author.ref("desk"), author.ref("seat")),
      author.require("store", "site:servedBy", author.ref("hall"), author.ref("case")),
    ],
  };
  const journal = new WorldJournal(genesis);
  const before = journal.snapshot();
  const writer = await installedWorldGeneration();
  const result = await writer.handle(journal, canonicalJson(wire), new AbortController().signal);
  return { result, genesis, journal, before, kit };
}

it("publishes a real furnished Level, cave and signed district together through Standard", async () => {
  const { result, genesis, journal } = await generate(88031);
  expect(result, canonicalJson(result)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const kit = await siteForLock(cold.head().catalog);
  const { plan } = await restoreSite(cold, undefined, kit);
  expect(plan.placed.map(({ form }) => form).sort()).toEqual(
    [
      "props:TravelChest",
      "rift:Sink",
      "furnish:WritingDesk",
      "street-fixtures:Fence",
      "rooms:Wing",
      "street-fixtures:StreetLight",
      "furnish:SpindleChair",
    ].sort(),
  );
  expect(plan.districts?.map(({ item }) => item.form)).toEqual([
    "built:Dwelling",
    "built:Dwelling",
    "built:Dwelling",
  ]);
  const mesh = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
  const parts = mesh.batches.flatMap(({ parts }) => parts);
  for (const owner of ["hall", "deep", "seat", "desk", "fence", "light", "case"])
    expect(parts.some((p) => p.owner === owner && p.faceCount > 0)).toBe(true);
  expect(plan.placed.filter(({ bay }) => bay?.owner === "hall")).toHaveLength(3);
}, 30000);

it("does not publish the other packs when the independent rocky passage is unsupported", async () => {
  const { result, journal, before } = await generate(318407);
  expect(result).toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
  expect(journal.snapshot().head).toBe(before.head);
  expect(journal.snapshot().view).toBe(before.view);
  expect(journal.batches(undefined, 1)).toEqual([]);
}, 15000);
