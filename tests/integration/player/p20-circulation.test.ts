import { expect, it } from "vitest";
import {
  author,
  canonicalJson,
  parseWorldSeed,
  parseLocalId,
  type GenerationDraft,
} from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import {
  buildSiteGeometry,
  sitePose,
  siteIssue,
  verifySite,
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

const uuid = "c876c193-164a-4f3a-b555-8e50c4a9335e";
/** @param cycle - Close an otherwise legal tree via an additional back-edge.
 * @returns The public writer's response to connectivity, service and height
 * constraints. No chamber position, port, radius or stair location is given. */
async function generate(cycle = false) {
  const run = allocatePlayerDraft(parseWorldSeed(527713), uuid);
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
    style: { period: 0.41, richness: 0.79, hue: 329 },
    items: [
      { id: "venue", form: "rooms:Interior", pin: [15, 13], floors: 2, facing: "south" },
      { id: "work", form: "furnish:WritingDesk" },
      { id: "chair", form: "furnish:SpindleChair" },
      { id: "store", form: "props:Hamper" },
      { id: "light", form: "light", pin: [18, 28] },
    ],
    links: [{ kind: "connect", from: "venue", to: "light", distance: 1 }],
  };
  const source = await capability.author(
    run.seed,
    uuid,
    new Map([["sketch", canonicalJson(sketch)]]),
  );
  const draft = JSON.parse(source.command) as GenerationDraft;
  const graph = {
    kind: "graph",
    directed: true,
    nodes: ["entry", "lower", "west", "loft", "annex", "end", "drum"],
    edges: [
      { id: "one", from: "entry", to: "west" },
      { id: "two", from: "entry", to: "loft" },
      { id: "three", from: "entry", to: "lower" },
      { id: "four", from: "loft", to: "end" },
      { id: "five", from: "loft", to: "annex" },
      { id: "six", from: "loft", to: "drum" },
      ...(cycle ? [{ id: "loop", from: "end", to: "entry" }] : []),
    ],
  };
  const wire = {
    ...draft,
    shapes: { ...draft.shapes, modules: graph },
    constraints: [
      ...draft.constraints,
      author.require("paths", "rooms:circulation", author.ref("venue"), author.shape("modules")),
      author.require("use", "site:servedBy", author.ref("venue"), author.ref("work")),
      author.require("pair", "site:servedBy", author.ref("work"), author.ref("chair")),
      author.require("storage", "site:servedBy", author.ref("venue"), author.ref("store")),
    ],
  };
  const journal = new WorldJournal(genesis),
    before = journal.snapshot();
  const writer = await installedWorldGeneration();
  const result = await writer.handle(journal, canonicalJson(wire), new AbortController().signal);
  return { result, journal, genesis, before, graph };
}
it("fits a directed chamber tree with two junctions and retains its exact connections on cold transfer", async () => {
  const { result, journal, genesis, graph } = await generate();
  expect(result, canonicalJson(result).slice(0, 1200)).toMatchObject({ kind: "Committed" });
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
    const topology = hall.topology;
    if (!topology) throw Error("Missing owner graph");
    expect(hall).toMatchObject({ form: "rooms:Circulation", floors: 2 });
    expect(topology.operation).toBe("rooms:circulation");
    expect(topology.graph).toEqual({
      ...graph,
      nodes: [...graph.nodes].sort(),
      edges: [...graph.edges].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
    });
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
        .map((p) => {
          const vertex = batch.indices[3 * p.firstFace];
          if (vertex === undefined) throw Error("No landed support");
          return { ...p, ...siteRangeBehavior(batch, p), y: batch.positions[3 * vertex + 1] };
        }),
    );
    const floors = parts.filter((p) => /^cell\.n_[^.]+\.floor\.deck$/u.test(p.part));
    expect(floors.filter((p) => p.faceCount === 4)).toHaveLength(6);
    expect(floors.filter((p) => p.faceCount > 24)).toHaveLength(1);
    for (const id of graph.nodes) {
      const floor = floors.find((p) => p.part === "cell.n_" + id + ".floor.deck");
      expect(floor).toMatchObject({ solid: true, opaque: true });
      const low = ["entry", "lower", "west"].includes(id);
      expect(floor?.y).toBeCloseTo(hall.y + (low ? 0.09 : 3.29));
    }
    const treads = parts.filter((p) => p.part.endsWith(".tread.deck"));
    expect(treads).toHaveLength(31);
    expect(treads.every((p) => p.solid && p.part.startsWith("link.e_two."))).toBe(true);
    for (const { id } of graph.edges)
      if (id !== "two")
        expect(parts.find((p) => p.part === "link.e_" + id + ".bay.0.floor.deck")).toMatchObject({
          solid: true,
          opaque: true,
        });
    if (detail !== "near") continue;
    // Same tree size, same degrees, still valid. Two endpoints have moved
    // between floors. Neither swapped draw nor substituted operator may pass.
    const switched = {
      ...topology,
      graph: {
        ...topology.graph,
        edges: topology.graph.edges.map((e) =>
          e.id === "one"
            ? { ...e, to: parseLocalId("annex", "") }
            : e.id === "five"
              ? { ...e, to: parseLocalId("west", "") }
              : e,
        ),
      },
    };
    for (const swap of [switched, { ...topology, operation: "rooms:use.Branching" }])
      expect(
        verifySite(
          request,
          {
            ...plan,
            placed: plan.placed.map((p) => (p.id === hall.id ? { ...p, topology: swap } : p)),
          },
          kit.stock,
        ),
      ).toBe(false);
    expect(
      siteIssue(
        { ...request, items: request.items.map((i) => (i.id === "work" ? { ...i, topology } : i)) },
        kit.stock,
      ),
    ).toBe("Unbound stock graph");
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
      expect(verify({ ...hall, topology: switched }, local)).toBe(false);
      const broken = structuredClone(local);
      let changed = false;
      for (const batch of broken.batches) {
        const step = batch.parts.find((p) => p.part === "link.e_two.bay.13.tread.deck");
        if (!step) continue;
        const i = batch.indices[3 * step.firstFace];
        if (i === undefined) throw Error("Bad tread index");
        const y = batch.positions[3 * i + 1];
        if (y === undefined) throw Error("Bad tread position");
        batch.positions[3 * i + 1] = y + 0.07;
        changed = true;
      }
      expect(changed).toBe(true);
      expect(verify(hall, broken)).toBe(false);
    }
  }
}, 45000);
it("leaves no partial interior when a required cycle cannot be embedded", async () => {
  const { result, journal, before } = await generate(true);
  expect(result.kind).toBe("Unresolved");
  expect(journal.snapshot().view).toBe(before.view);
  expect(journal.head().revision).toBe(0);
  expect(journal.batches(undefined, 1)).toEqual([]);
}, 18000);
