import { expect, it } from "vitest";
import {
  author,
  canonicalJson,
  parseWorldSeed,
  parseLocalId,
  type GenerationDraft,
} from "@scenurgy/contracts";
import { openRequirementEditor, type GraphEdit } from "@scenurgy/world-host/requirement-editor";
import { legacyRoomsV13 } from "@scenurgy/levels-pack/site-stock";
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
 * @param edit - Optional named connections through the same ordinary Composer controls.
 * @returns The public writer's response to connectivity, service and height
 * constraints. No chamber position, port, radius or stair location is given. */
async function generate(cycle = false, edit?: GraphEdit) {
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
  const graph = edit?.graph ?? {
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
  const services = [
    author.require("use", "site:servedBy", author.ref("venue"), author.ref("work")),
    author.require("pair", "site:servedBy", author.ref("work"), author.ref("chair")),
    author.require("storage", "site:servedBy", author.ref("venue"), author.ref("store")),
  ];
  const journal = new WorldJournal(genesis),
    before = journal.snapshot();
  let command: string;
  if (edit) {
    const grant = await capability.admission(run);
    const editor = await openRequirementEditor(
      canonicalJson({ ...draft, constraints: [...draft.constraints, ...services] }),
      grant.metadata,
      grant.authority,
      undefined,
      grant.graphIssue,
    );
    const added = await editor.apply({
      id: "paths",
      op: "rooms:circulation",
      args: [JSON.stringify(author.ref("venue")), edit],
      priority: { strength: "hard" },
    });
    const reviewed = await capability.review(run, added.command);
    expect(reviewed.hash).toBe(added.hash);
    command = reviewed.command;
  } else {
    command = canonicalJson({
      ...draft,
      shapes: { ...draft.shapes, modules: graph },
      constraints: [
        ...draft.constraints,
        author.require("paths", "rooms:circulation", author.ref("venue"), author.shape("modules")),
        ...services,
      ],
    });
  }
  const writer = await installedWorldGeneration();
  const result = await writer.handle(journal, command, new AbortController().signal);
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
it("leaves no partial interior when a required odd cycle cannot be embedded", async () => {
  const { result, journal, before } = await generate(true);
  expect(result.kind).toBe("Unresolved");
  expect(journal.snapshot().view).toBe(before.view);
  expect(journal.head().revision).toBe(0);
  expect(journal.batches(undefined, 1)).toEqual([]);
}, 18000);

/** An acyclic dependency graph still contains a physical loop. Two paths
 * meet the same landing, so the final span gets no new room to move.
 * Distinct named branches and a real stair preclude a ring-only template. */
const circuit: GraphEdit = {
  name: "wings",
  graph: {
    kind: "graph",
    directed: true,
    nodes: ["vestibule", "tower", "east", "west", "studio", "annex", "landing", "court"],
    edges: [
      { id: "a", from: "vestibule", to: "tower" },
      { id: "b", from: "vestibule", to: "court" },
      { id: "c", from: "court", to: "west" },
      { id: "d", from: "court", to: "east" },
      { id: "e", from: "west", to: "landing" },
      { id: "f", from: "east", to: "landing" },
      { id: "g", from: "landing", to: "studio" },
      { id: "h", from: "west", to: "annex" },
    ],
  },
};

/** @param mesh - One transferred owner. @param part - Addressed span.
 * @param delta - Local displacement in metres. @returns A changed buffer
 * with exactly the original IDs, triangle counts and graph commitments. */
function offsetSpan(mesh: SiteGeometry, part: string, delta: readonly number[]) {
  const broken = structuredClone(mesh);
  let touched = 0;
  for (const batch of broken.batches) {
    const moved = new Set<number>();
    for (const range of batch.parts) {
      if (range.part !== part) continue;
      for (const index of batch.indices.subarray(
        3 * range.firstFace,
        3 * (range.firstFace + range.faceCount),
      )) {
        if (moved.has(index)) continue;
        moved.add(index);
        for (const [i, d] of delta.entries()) {
          const k = 3 * index + i,
            before = batch.positions[k];
          if (before === undefined) throw Error("Missing index");
          batch.positions[k] = before + d;
        }
        touched++;
      }
    }
  }
  expect(touched).toBeGreaterThan(2);
  return broken;
}

it("fits two ways into one landing through Composer and rejects an open seam or a blocked return after cold transfer", async () => {
  const { result, journal, genesis } = await generate(false, circuit);
  expect(result, canonicalJson(result).slice(0, 700)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const kit = await siteForLock(cold.head().catalog);
  for (const detail of ["near", "far"] as const) {
    const signal = new AbortController().signal;
    const { plan, request, readback } = await restoreSite(cold, undefined, kit, undefined, {
      signal,
      detail,
      maxBytes: 8 * 1024 * 1024,
    });
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
    const check = readback?.open(request, plan, cold.head().catalog, detail, signal);
    if (!check) throw Error("No independent transfer check");
    check.accept(0, mesh);
    expect(check.finish(mesh)).toBeGreaterThan(0);
    const owner = plan.placed.find((p) => p.id === "venue");
    if (!owner?.topology) throw Error("Unbound component graph");
    expect(owner.topology.graph.edges).toEqual(circuit.graph.edges);
    expect(plan.placed.find((p) => p.id === "work")?.bay?.owner).toBe(owner.id);
    const levels = new Map<string, number>();
    const spans = new Set<string>();
    let treads = 0;
    for (const batch of mesh.batches)
      for (const range of batch.parts) {
        if (range.owner !== owner.id) continue;
        if (range.part.endsWith(".tread.deck")) treads++;
        const id = /^cell\.n_([^.]+)\.floor\.deck$/u.exec(range.part)?.[1];
        const edge = /^link\.e_([^.]+)\.bay\.0\.floor\.deck$/u.exec(range.part)?.[1];
        if (!id && !edge) continue;
        expect(siteRangeBehavior(batch, range)).toMatchObject({ solid: true, opaque: true });
        const k = batch.indices[3 * range.firstFace];
        const y = k === undefined ? undefined : batch.positions[3 * k + 1];
        if (y === undefined) throw Error("Absent support");
        if (id) levels.set(id, y);
        if (edge) spans.add(edge);
      }
    expect(new Set(levels.values()).size).toBe(2);
    expect(levels.size).toBe(8);
    expect(treads).toBe(31);
    expect(spans.size).toBe(7);
    for (const side of ["c", "d", "e", "f"]) expect(spans.has(side)).toBe(true);
    for (const room of ["west", "east", "landing"])
      expect(levels.get(room)).toBe(levels.get("court"));
    if (detail !== "near") continue;
    const recipe = kit.stock.form(owner.form);
    const verify = recipe?.verify;
    const previous = legacyRoomsV13.recipes.find((r) => r.form === owner.form);
    if (!recipe || !verify || !previous) throw Error("Expected both provider editions");
    expect(previous.graphIssue?.(owner.topology.graph)).toBeDefined();
    expect(
      stockExtents(owner, plan.cellSize, plan.seed, undefined, siteStockRegistry([previous])),
    ).toBeUndefined();
    const samples: SiteGeometry[] = [];
    const observe = siteStockRegistry([
      {
        ...recipe,
        verify(item, local) {
          samples.push(local);
          return verify(item, local);
        },
      },
    ]);
    expect(stockExtents(owner, plan.cellSize, plan.seed, undefined, observe)).toBeDefined();
    expect(samples.map((m) => m.detail)).toEqual(["near", "far"]);
    for (const local of samples) {
      expect(previous.verify(owner, local)).toBe(false);
      expect(verify(owner, offsetSpan(local, "link.e_f.bay.0.floor.deck", [0.05, 0, 0.05]))).toBe(
        false,
      );
      expect(verify(owner, offsetSpan(local, "link.e_e.bay.0.ceiling.wall", [0, -1.45, 0]))).toBe(
        false,
      );
    }
  }
}, 45000);
