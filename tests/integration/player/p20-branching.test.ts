import { expect, it } from "vitest";
import { author, canonicalJson, parseWorldSeed, type GenerationDraft } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import {
  buildSiteGeometry,
  sitePose,
  siteRangeBehavior,
  siteStockRegistry,
  stockExtents,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";

const uuid = "b376c090-164a-4f3a-b555-8e50c4a9335e";
/** @param exclude - Disallow the last eligible topology as a negative control.
 * @returns The real public writer's result; no bespoke node list, constructed
 * mesh, room address or prescribed arrangement is present in the input. */
async function generate(exclude = false) {
  const run = allocatePlayerDraft(parseWorldSeed(984743), uuid);
  const kit = await bundledSite();
  const { capability, genesis } = await resolvePlayerCatalog(kit.metadata.lock, run);
  const sketch: SiteSketch = {
    size: 31,
    cellSize: 3,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    style: { period: 0.74, richness: 0.68, hue: 173 },
    items: [
      { id: "venue", form: "rooms:Interior", pin: [15, 13], floors: 2, facing: "south" },
      { id: "work", form: "furnish:WritingDesk" },
      { id: "chair", form: "furnish:SpindleChair" },
      { id: "store", form: "props:Hamper" },
      { id: "light", form: "light", pin: [18, 27] },
    ],
    links: [{ kind: "connect", from: "venue", to: "light", distance: 1 }],
  };
  const source = await capability.author(
    run.seed,
    uuid,
    new Map([["sketch", canonicalJson(sketch)]]),
  );
  const draft = JSON.parse(source.command) as GenerationDraft;
  const wire = {
    ...draft,
    constraints: [
      ...draft.constraints,
      author.require("split", "rooms:use.Branching", author.ref("venue")),
      author.require("through", "site:limit", "rooms:ThreeWay", 0),
      ...(exclude ? [author.require("forbid", "site:limit", "rooms:FourWay", 0)] : []),
      author.require("use", "site:servedBy", author.ref("venue"), author.ref("work")),
      author.require("pair", "site:servedBy", author.ref("work"), author.ref("chair")),
      author.require("storage", "site:servedBy", author.ref("venue"), author.ref("store")),
    ],
  };
  const journal = new WorldJournal(genesis),
    before = journal.snapshot();
  const writer = await installedWorldGeneration();
  const result = await writer.handle(journal, canonicalJson(wire), new AbortController().signal);
  return { result, journal, genesis, before };
}
/** @param mesh - Single owner as seen by the installed readback.
 * @param part - Semantic range to displace. @param axis - Transverse or vertical.
 * @param delta - Shift in metres without changing any catalog or graph metadata.
 * @returns A valid indexed buffer whose physical route is no longer valid. */
function displace(mesh: SiteGeometry, part: string, axis: 0 | 1, delta: number) {
  const copy = structuredClone(mesh);
  let touched = 0;
  for (const batch of copy.batches) {
    const moved = new Set<number>();
    for (const range of batch.parts) {
      if (range.part !== part) continue;
      for (const vertex of batch.indices.subarray(
        3 * range.firstFace,
        3 * (range.firstFace + range.faceCount),
      )) {
        if (moved.has(vertex)) continue;
        moved.add(vertex);
        const index = 3 * vertex + axis;
        const before = batch.positions[index];
        if (before === undefined) throw Error("Bad connector index");
        batch.positions[index] = before + delta;
        touched++;
      }
    }
  }
  expect(touched).toBeGreaterThan(2);
  return copy;
}

it("routes independent structural and service demands through the installed Standard host", async () => {
  const { result, journal, genesis } = await generate();
  expect(result, canonicalJson(result).slice(0, 700)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const kit = await siteForLock(cold.head().catalog);
  for (const detail of ["near", "far"] as const) {
    const signal = new AbortController().signal;
    const { plan, request, readback } = await restoreSite(cold, undefined, kit, undefined, {
      detail,
      maxBytes: 8 * 1024 * 1024,
      signal,
    });
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
    const issued = readback?.open(request, plan, cold.head().catalog, detail, signal);
    if (!issued) throw Error("Missing rooms receipt");
    issued.accept(0, mesh);
    expect(issued.finish(mesh)).toBeGreaterThan(0);
    const find = (id: string) => {
      const piece = plan.placed.find((p) => p.id === id);
      if (!piece) throw Error("Missing " + id);
      return piece;
    };
    const hall = find("venue");
    expect(hall).toMatchObject({ form: "rooms:FourWay", floors: 2 });
    expect(plan.tiles.some((t) => t.road)).toBe(true);
    const centre = sitePose(hall, plan.cellSize);
    expect(centre.turn).toBe(0);
    const desk = sitePose(find("work"), plan.cellSize);
    for (const id of ["chair", "work", "store"]) {
      const item = find(id),
        pose = sitePose(item, plan.cellSize);
      expect(item.bay?.owner).toBe(hall.id);
      expect(item.y - hall.y).toBeCloseTo(0.09);
      expect(Math.abs(pose.x - centre.x)).toBeGreaterThan(0.57);
      if (id === "chair") expect(pose.turn).toBe((desk.turn + 2) % 4);
    }
    const parts = mesh.batches.flatMap((batch) =>
      batch.parts
        .filter((p) => p.owner === hall.id)
        .map((p) => ({ ...p, ...siteRangeBehavior(batch, p) })),
    );
    const floors = parts.filter((p) => /^cell\.arm\d+\.floor\.deck$/u.test(p.part));
    expect(floors.filter((p) => p.faceCount === 4)).toHaveLength(2);
    expect(floors.filter((p) => p.faceCount > 24)).toHaveLength(1);
    const runs = parts.filter((p) => /^link\.arm\d+\.bay\.0\.floor\.deck$/u.test(p.part));
    expect(runs).toHaveLength(3);
    expect(runs.every((p) => p.solid && p.opaque && p.faceCount === 2)).toBe(true);
    expect(parts.filter((p) => p.part.endsWith(".tread.deck"))).toHaveLength(31);

    if (detail !== "near") continue;
    // Ask the exact issued recipe to emit both untransformed tiers. Move
    // only off-axis surfaces: the original centreline proof cannot see them.
    const recipe = kit.stock.form(hall.form);
    const verify = recipe?.verify;
    if (!recipe || !verify) throw Error("Missing physical proof");
    const observed: SiteGeometry[] = [];
    const stock = siteStockRegistry([
      {
        ...recipe,
        verify: (item, local) => {
          observed.push(local);
          return verify(item, local);
        },
      },
    ]);
    expect(stockExtents(hall, plan.cellSize, plan.seed, undefined, stock)).toBeDefined();
    expect(observed.map((m) => m.detail)).toEqual(["near", "far"]);
    for (const local of observed) {
      // Five centimetres missing at a portal, then a low beam across the
      // opposite portal. Both preserve labels, faces and original endpoints.
      expect(verify(hall, displace(local, "link.arm0.bay.0.floor.deck", 0, 0.05))).toBe(false);
      expect(verify(hall, displace(local, "link.arm1.bay.0.ceiling.wall", 1, -1.35))).toBe(false);
    }
  }
}, 30000);
it("leaves no partial interior when all eligible topologies are forbidden", async () => {
  const { result, journal, before } = await generate(true);
  expect(result.kind).toBe("Unresolved");
  expect(journal.snapshot().view).toBe(before.view);
  expect(journal.head().revision).toBe(0);
  expect(journal.batches(undefined, 1)).toEqual([]);
}, 18000);
