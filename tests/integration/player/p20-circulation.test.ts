import { expect, it } from "vitest";
import {
  author,
  canonicalJson,
  parseWorldSeed,
  parseLocalId,
  type GenerationDraft,
} from "@scenurgy/contracts";
import { openRequirementEditor, type GraphEdit } from "@scenurgy/world-host/requirement-editor";
import { legacyRoomsV13, legacyRoomsV14, legacyRoomsV15 } from "@scenurgy/levels-pack/site-stock";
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
 * @param floors - Requested count of distinct levels, never explicit elevations.
 * @returns The public writer's response to connectivity, service and height
 * constraints. No chamber position, port, radius or stair location is given. */
async function generate(cycle = false, edit?: GraphEdit, floors = 2) {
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
      { id: "venue", form: "rooms:Interior", pin: [15, 13], floors, facing: "south" },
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

type Point = readonly [number, number, number];

/** @param mesh - The entire published world in observation coordinates.
 * @param owner - Exact role, not a role guessed from part prefixes.
 * @param graph - Every ordered requirement, including redundant closures.
 * @param floors - Number of distinct elevations requested.
 * Read independent physical seam planes at both ends of every flat link,
 * without using nominal station pitch or consulting the fitted solver.
 * Mesh fans start with their pivot. A socket is a planar cut in a convex
 * outline, so the extreme projection along the axis is its exact seat. */
function checkThresholds(
  mesh: SiteGeometry,
  owner: string,
  graph: GraphEdit["graph"],
  floors: number,
) {
  const rooms = new Map<string, Point[]>(),
    spans = new Map<string, Point[]>();
  const stairs: string[] = [];
  for (const batch of mesh.batches)
    for (const part of batch.parts) {
      if (part.owner !== owner) continue;
      const room = /^cell\.n_([^.]+)\.floor\.deck$/u.exec(part.part)?.[1];
      const walk = /^link\.e_([^.]+)\.bay\.\d+\.(tread|floor)\.deck$/u.exec(part.part);
      const name = room ?? walk?.[1];
      if (!name) continue;
      expect(siteRangeBehavior(batch, part)).toMatchObject({ solid: true, opaque: true });
      if (walk?.[2] === "tread") stairs.push(name);
      const surface = room ? rooms : spans;
      const points = surface.get(name) ?? [];
      for (const v of batch.indices.subarray(
        3 * part.firstFace,
        3 * (part.firstFace + part.faceCount),
      )) {
        const x = batch.positions[3 * v],
          y = batch.positions[3 * v + 1],
          z = batch.positions[3 * v + 2];
        if (x === undefined || y === undefined || z === undefined)
          throw Error("Missing floor corner");
        points.push([x, y, z]);
      }
      surface.set(name, points);
    }
  expect(rooms.size).toBe(graph.nodes.length);
  expect(spans.size).toBe(graph.edges.length);
  expect(stairs.length).toBe(floors === 2 ? 31 : 0);
  expect(new Set([...rooms.values()].map((points) => points[0]?.[1])).size).toBe(floors);
  for (const e of graph.edges) {
    const source = rooms.get(e.from),
      target = rooms.get(e.to),
      span = spans.get(e.id);
    const a = source?.[0],
      b = target?.[0];
    if (!source || !target || !a || !b || !span)
      throw Error("Missing requested physical connection");
    const axis = Math.abs(a[0] - b[0]) > 0.001 ? 0 : 2;
    const direction = Math.sign(b[axis] - a[axis]);
    const project = (p: Point) => direction * p[axis];
    expect(direction).not.toBe(0);
    expect(Math.max(...source.map(project))).toBeCloseTo(Math.min(...span.map(project)), 4);
    expect(Math.min(...target.map(project))).toBeCloseTo(Math.max(...span.map(project)), 4);
    if (a[1] !== b[1]) {
      expect(stairs).toHaveLength(31);
      expect(stairs.every((id) => id === e.id)).toBe(true);
    } else expect(span.every((p) => p[1] === a[1])).toBe(true);
  }
}

/** @param edit - A previously unseen graph, with no room positions.
 * @param floors - Number of levels. @param archived - Prior exact supplier.
 * @param seams - Edges in distinct routes that will independently be damaged.
 * Require each requested span on both cold tiers, even when removing one
 * would leave every chamber reachable by another route. */
async function confirmConnections(
  edit: GraphEdit,
  floors: number,
  archived: typeof legacyRoomsV13,
  seams: readonly [string, string],
) {
  const { result, journal, genesis } = await generate(false, edit, floors);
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
    expect(owner.topology.graph.edges).toEqual(
      [...edit.graph.edges].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
    );
    expect(plan.placed.find((p) => p.id === "work")?.bay?.owner).toBe(owner.id);
    checkThresholds(mesh, owner.id, edit.graph, floors);
    if (detail !== "near") continue;
    const recipe = kit.stock.form(owner.form);
    const verify = recipe?.verify;
    const previous = archived.recipes.find((r) => r.form === owner.form);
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
      expect(
        verify(
          owner,
          offsetSpan(local, "link.e_" + seams[0] + ".bay.0.floor.deck", [0.05, 0, 0.05]),
        ),
      ).toBe(false);
      expect(
        verify(
          owner,
          offsetSpan(local, "link.e_" + seams[1] + ".bay.0.ceiling.wall", [0, -1.45, 0]),
        ),
      ).toBe(false);
    }
  }
}
it("fits two ways into one landing through Composer and rejects an open seam or a blocked return after cold transfer", async () => {
  await confirmConnections(circuit, 2, legacyRoomsV13, ["f", "e"]);
}, 45000);

/** @param pairs - Named room connections in presentation order.
 * @returns A direct graph operand, not a portal assignment or room preset. */
function connections(pairs: readonly (readonly [string, string])[]): GraphEdit {
  return {
    name: "atrium",
    graph: {
      kind: "graph",
      directed: true,
      nodes: [...new Set(pairs.flat())],
      edges: pairs.map(([from, to], i) => ({ id: "link" + String(i + 1), from, to })),
    },
  };
}

it("closes two cycles sharing a four-port room, preserving all sixteen end planes on both cold tiers", async () => {
  const twin = connections([
    ["arc", "drawing"],
    ["arc", "spoke"],
    ["drawing", "hub"],
    ["spoke", "hub"],
    ["hub", "upper"],
    ["hub", "ramp"],
    ["upper", "study"],
    ["ramp", "study"],
  ]);
  await confirmConnections(twin, 1, legacyRoomsV14, ["link3", "link7"]);
}, 45000);

it("closes two cycles sharing a passage beyond a separately fitted stair", async () => {
  const linked = connections([
    ["stairs", "west"],
    ["west", "mid"],
    ["mid", "east"],
    ["west", "side"],
    ["mid", "centre"],
    ["side", "centre"],
    ["east", "end"],
    ["centre", "end"],
  ]);
  await confirmConnections(linked, 2, legacyRoomsV14, ["link6", "link7"]);
}, 45000);

it("refuses three common neighbours on a cardinal lattice, with no partial publication", async () => {
  // Structurally admissible: two independent even loops and no room needs
  // more than three exits. Geometrically impossible: two distinct lattice
  // vertices have at most two common neighbours. No entry direction helps.
  const demand = connections([
    ["north", "left"],
    ["north", "middle"],
    ["north", "right"],
    ["left", "south"],
    ["middle", "south"],
    ["right", "south"],
  ]);
  const { journal, result, before } = await generate(false, demand, 1);
  expect(result.kind).toBe("Unresolved");
  expect(journal.snapshot().view).toBe(before.view);
  expect(journal.head().revision).toBe(0);
  expect(journal.batches(undefined, 1)).toEqual([]);
}, 30000);

it("measures six independent closures through all 12 chambers and 17 passages after recovery", async () => {
  const demand = connections([
    ["bow", "spur"],
    ["bow", "court"],
    ["bow", "bell"],
    ["court", "hall"],
    ["court", "deck"],
    ["spur", "side"],
    ["deck", "scope"],
    ["bell", "side"],
    ["bell", "hall"],
    ["bell", "rim"],
    ["side", "walk"],
    ["hall", "bay"],
    ["hall", "scope"],
    ["scope", "end"],
    ["rim", "walk"],
    ["rim", "bay"],
    ["bay", "end"],
  ]);
  await confirmConnections(demand, 1, legacyRoomsV15, ["link13", "link15"]);
}, 45000);

it("measures eleven rooms with a single entry branch to an elevated network on both cold tiers", async () => {
  const demand = connections([
    ["entry", "desk"],
    ["desk", "arch"],
    ["desk", "loft"],
    ["desk", "well"],
    ["arch", "axis"],
    ["well", "axis"],
    ["loft", "pier"],
    ["well", "pier"],
    ["arch", "yard"],
    ["axis", "bowl"],
    ["yard", "bowl"],
    ["loft", "stage"],
    ["pier", "leaf"],
    ["stage", "leaf"],
  ]);
  await confirmConnections(demand, 2, legacyRoomsV15, ["link11", "link14"]);
}, 45000);

it("refuses four internal four-way junctions in a parcel with only three such stations", async () => {
  // Degree, parity and reachability all pass. B, C, G and J each need all
  // four walls; only three cells can supply them in this physical envelope.
  const demand = connections([
    ["a", "b"],
    ["b", "c"],
    ["b", "d"],
    ["b", "e"],
    ["c", "f"],
    ["c", "g"],
    ["c", "h"],
    ["g", "i"],
    ["g", "j"],
    ["g", "k"],
    ["j", "l"],
    ["j", "m"],
    ["j", "n"],
  ]);
  const { journal, result, before } = await generate(false, demand, 2);
  expect(result.kind).toBe("Unresolved");
  expect(journal.snapshot().view).toBe(before.view);
  expect(journal.head().revision).toBe(0);
  expect(journal.batches(undefined, 1)).toEqual([]);
}, 30000);
