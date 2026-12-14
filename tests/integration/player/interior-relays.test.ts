import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  author,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  parseLocalId,
  type BoundedGraph,
} from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import { WorldJournal } from "@scenurgy/world";
import {
  buildSiteGeometry,
  siteFlights,
  sitePose,
  parcelCells,
  siteIssue,
  stockExtents,
  siteStockRegistry,
} from "@scenurgy/settlement-pack";
import { restoreSite, siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { relayRooms, walkableRooms } from "@scenurgy/levels-pack/site-stock";
import { nativeStandardPins } from "../../../apps/client/composition/site/native-connect.edition";
import {
  siteForLock,
  installPinnedSiteProviders,
} from "../../../apps/client/composition/site-installation";
import { walkableRoomsCatalog } from "../../../apps/client/composition/site/walkable-rooms.edition";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { siteOutputBytes } from "../../../apps/client/compute/site";
import { walkRooms } from "../settlement/room-walk";

const signal = new AbortController().signal;
const uuid = "dda2d16b-6136-4247-9000-4fb4bce17621";
// Unlike the shipped loop, both short wings are dead ends and the
// second fork has a separate service approach. IDs encode no bearing.
function circulation(letter: number, mask = 0) {
  const arcs = [
    [0, 1],
    [0, 2],
    [0, 3],
    [2, 4],
    [1, 5],
    [5, 6],
    [6, 7],
    [6, 8],
    ...(mask & 1 ? [[3, 9]] : []),
    ...(mask & 16
      ? [
          [8, 11],
          [5, 11],
        ]
      : []),
    ...(mask & 2 ? [[5, 10]] : []),
    ...(mask & 4 ? [[8, 11]] : []),
    ...(mask & 8
      ? [
          [8, 11],
          [11, 12],
          [11, 13],
          [12, 14],
          [13, 14],
        ]
      : []),
  ];
  const room = (id: number) => parseLocalId("r" + String((5 * id + letter) % 17), "");
  const edges = arcs.map(([a, b], i) => ({
    id: parseLocalId("path" + String((7 * i + letter) % 17), ""),
    from: room(Number(a)),
    to: room(Number(b)),
  }));
  function sub(rows: typeof edges): BoundedGraph {
    return {
      kind: "graph",
      directed: true,
      nodes: [...new Set(rows.flatMap((e) => [e.from, e.to]))].sort(),
      edges: [...rows].sort((a, b) => (a.id < b.id ? -1 : 1)),
    };
  }
  return { plan: sub(edges), bends: sub(edges.filter((_, i) => i === 3 || i === 6)) };
}
type Kit = Awaited<ReturnType<typeof siteForLock>>;
async function publish(kit: Kit, floors: number, seed: number, publicTool = true) {
  const context = allocatePlayerDraft(parseWorldSeed(seed), uuid);
  const root = playerGenesis(context, kit.metadata.lock);
  const journal = new WorldJournal(root);
  const sketch = siteDraft(root, {
    size: 31,
    cellSize: 3.8,
    style: { period: 0.12, richness: 0.8, hue: 46 },
    samples: [],
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    items: [
      { id: "hall", form: "rooms:Interior", floors, pin: [15, 16], facing: "north" },
      { id: "desk", form: "furnish:WritingDesk" },
      { id: "seat", form: "furnish:SpindleChair" },
      { id: "case", form: "props:TravelChest" },
      { id: "point", form: "well", pin: [15, 1] },
    ],
    links: [{ from: "hall", to: "point", kind: "connect", distance: 1 }],
  });
  const graph = circulation(seed);
  const request = canonicalJson({
    ...sketch,
    shapes: { ...sketch.shapes, ...graph },
    constraints: [
      ...sketch.constraints,
      author.require("circulate", "rooms:circulation", author.ref("hall"), author.shape("plan")),
      author.require("arc", "rooms:curveAt", author.ref("hall"), author.shape("bends")),
      author.require("write", "site:servedBy", author.ref("hall"), author.ref("desk")),
      author.require("sit", "site:servedBy", author.ref("desk"), author.ref("seat")),
      author.require("stow", "site:servedBy", author.ref("hall"), author.ref("case")),
    ],
  });
  if (publicTool) {
    const { capability } = await resolvePlayerCatalog(kit.metadata.lock, context);
    const review = await capability.review(context, request);
    const linked = await capability.editFields?.link?.(review);
    if (!linked) throw Error("Unlinked graph");
    expect((await linked.author(root.seed, uuid, linked.fields)).hash).toBe(review.hash);
  }
  const generation = await siteGeneration(journal, undefined, { installation: kit });
  const result = await generation.handle(request, signal);
  return { journal, root, result, graph };
}
async function check(kit: Kit, floors: number, seed: number, publicTool = true) {
  const { journal, root, result, graph } = await publish(kit, floors, seed, publicTool);
  expect(result, JSON.stringify(result).slice(0, 350)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint())).fork(
    parseDurableId("test:revisit", ""),
  );
  for (const detail of ["near", "far"] as const) {
    const { plan, request, readback } = await restoreSite(cold, undefined, kit, undefined, {
      detail,
      maxBytes: siteOutputBytes,
      signal,
    });
    const find = (id: string) => {
      const p = plan.placed.find((x) => x.id === id);
      if (!p) throw Error("Missing " + id);
      return p;
    };
    const hall = find("hall");
    expect(hall).toMatchObject({
      floors,
      at: [15, 16],
      turn: 2,
      topology: {
        graph: graph.plan,
        selection: { operation: "rooms:curveAt", edges: graph.bends.edges.map((e) => e.id) },
      },
    });
    expect(find("point").at).toEqual([15, 1]);
    const desk = sitePose(find("desk"), plan.cellSize),
      seat = sitePose(find("seat"), plan.cellSize);
    expect(Math.hypot(desk.x - seat.x, desk.z - seat.z)).toBeCloseTo(0.94);
    for (const id of ["desk", "seat", "case"]) expect(find(id).bay?.owner).toBe(hall.id);
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
    const proof = readback?.open(request, plan, root.catalog, detail, signal);
    if (!proof) throw Error("No terminal readback");
    proof.accept(0, mesh);
    expect(proof.finish(mesh)).toBeGreaterThan(0);
    const flights = siteFlights(mesh, plan)?.flights;
    if (!flights) throw Error("Missing measured flight");
    for (const [level, f] of flights.entries()) {
      expect(f).toMatchObject({ owner: hall.id, count: 31, axis: "z", direction: 1 });
      expect(f.first[1]).toBeCloseTo(hall.y + 0.09 + (level * 31 * 53) / 512, 5);
      expect(f.rise).toBeCloseTo(53 / 512, 6);
      if (level === 0) expect(f.first[0]).toBeCloseTo(0, 5);
      else expect(Math.abs(f.first[0])).toBeGreaterThanOrEqual(8);
    }
    expect(flights).toHaveLength(floors - 1);
    if (detail === "near") expect(await walkRooms(plan, mesh, hall)).toBeGreaterThan(1800);
  }
}
it("walks a new rotated public graph between two fixed street stations without moving the writing group", async () => {
  const kit = await siteForLock(walkableRoomsCatalog);
  await check(kit, 2, 2468);
  const tooTall = await publish(kit, 3, 2468);
  expect(tooTall.result.kind).toBe("Unresolved");
  expect(tooTall.journal.head().revision).toBe(0);
}, 60000);

it("reads and walks two distinct native flights with no shared fan or guessed height", async () => {
  const kit = await installPinnedSiteProviders(
    nativeStandardPins.filter(([ns]) => ns !== "rooms"),
    [relayRooms],
  );
  expect(kit.metadata.lock).not.toBe(walkableRoomsCatalog);
  await check(kit, 3, 2468, false);
  const tooTall = await publish(kit, 4, 2468, false);
  expect(tooTall.result.kind).toBe("Unresolved");
  expect(tooTall.journal.head().revision).toBe(0);
}, 60000);

// Exercise actual provider and independent near/far receipts, not a
// second graph planner in the test. Each extra branch modifies a
// different-depth node. The top cycle and its free limbs are orthogonal.
function offered(edition: typeof relayRooms) {
  const row = edition.recipes.find((r) => r.stepSlots);
  if (!row) throw Error("No measured walkway");
  return row;
}
function local(floors: number, mask: number, seed: number) {
  const row = offered(floors === 3 ? relayRooms : walkableRooms);
  const { plan: graph, bends } = circulation(seed, mask);
  const item = {
    id: "lodge",
    form: row.form,
    support: "land",
    entrance: true,
    ...parcelCells(row, 3.8),
    floors,
    style: { period: (seed % 9) / 8, richness: (seed % 7) / 6, hue: (seed * 31) % 360 },
    topology: {
      operation: "rooms:circulation",
      graph,
      selection: { operation: "rooms:curveAt", edges: bends.edges.map((e) => e.id) },
    },
  } as const;
  return { row, item };
}
it("checks mixed names, extra limbs and a closed upper route in both details", () => {
  for (const floors of [2, 3]) {
    const extents: number[] = [];
    for (let mask = 0; mask <= 9; mask++) {
      const seed = 113 * (mask + 1) + floors;
      const { row, item } = local(floors, mask, seed);
      const inspected: string[] = [];
      const registry = siteStockRegistry([
        {
          ...row,
          verify(input, geometry) {
            const ok = row.verify(input, geometry);
            if (ok) inspected.push(geometry.detail);
            return ok;
          },
        },
      ]);
      let debit = 0;
      const bounds = stockExtents(
        item,
        3.8,
        seed,
        () => {
          debit++;
        },
        registry,
      );
      if (!bounds) throw Error("No fit: " + String(floors) + "/" + String(mask));
      expect(inspected).toEqual(["near", "far"]);
      expect(debit).toBeGreaterThan(0);
      expect(bounds.max[1]).toBeGreaterThan((floors - 1) * 3.2 + 3);
      expect(Math.abs(bounds.min[2])).toBeLessThanOrEqual(1.9 * item.depth);
      extents.push(Math.round(bounds.max[1] * 1000));
    }
    expect(new Set(extents).size).toBeGreaterThan(4);
  }
}, 45000);
// At 9.5 m pitch both parcel envelopes resolve to the same cell span.
// Compare every submitted face, not just counts or global bounds. Only
// cross-part interleaving may change, never a vertex, a shade, a role,
// winding, collision flag or per-part order.
it("coalesces outer panels without changing a single per-part physical or optical receipt", () => {
  const seed = 115;
  const step = 9.5;
  const { row: before, item: base } = local(2, 0, seed);
  const after = offered(relayRooms);
  const footprint = parcelCells(before, step);
  expect(parcelCells(after, step)).toEqual(footprint);
  const item = { ...base, ...footprint };
  function measure(row: typeof before) {
    let runs = 0;
    const parts = new Map<string, ReturnType<typeof createHash>>();
    const registry = siteStockRegistry([
      {
        ...row,
        build(frame, ...args) {
          const emit = frame.mesh.face.bind(frame.mesh);
          const latest = new Map<string, string>();
          frame.mesh.face = (...face) => {
            const key = JSON.stringify([frame.fine, ...face.slice(0, 3)]);
            const material = String(face[2]);
            if (latest.get(material) !== key) runs++;
            latest.set(material, key);
            const digest = parts.get(key) ?? createHash("sha256");
            parts.set(key, digest.update(JSON.stringify(face)));
            emit(...face);
          };
          try {
            row.build(frame, ...args);
          } finally {
            frame.mesh.face = emit;
          }
        },
      },
    ]);
    expect(stockExtents(item, step, seed, undefined, registry)).toBeDefined();
    const totals = createHash("sha256");
    for (const [key, digest] of [...parts].sort(([a], [b]) => (a < b ? -1 : 1)))
      totals.update(key).update(digest.digest());
    return { hash: totals.digest("hex"), runs };
  }
  const first = measure(before),
    last = measure(after);
  expect(last.hash).toBe(first.hash);
  expect(last.runs).toBeLessThan(first.runs);
}, 30000);
it("refuses an occupied landing rather than cutting a raised loop or reassigning a hard bend", () => {
  // The square 5→6→8→11←5 has no nested cuts. At either of
  // the remaining forks the only new rise would have to start on
  // the occupied arrival fan. Both horizontal bends remain hard.
  const seed = 137;
  const { item, row } = local(3, 16 | 1, seed);
  const registry = siteStockRegistry([row]);
  expect(stockExtents(item, 3.8, seed, undefined, registry)).toBeUndefined();
  expect(stockExtents({ ...item, floors: 2 }, 3.8, seed, undefined, registry)).toBeDefined();
}, 15000);
it("propagates the caller's interruption through panel emission", () => {
  const { item, row } = local(3, 9, 139);
  const abort = new Error("Owner withdrew request");
  let left = 2000;
  expect(() =>
    stockExtents(
      item,
      3.8,
      139,
      () => {
        if (--left === 0) throw abort;
      },
      siteStockRegistry([row]),
    ),
  ).toThrow(abort);
  expect(left).toBe(0);
  // A withdrawn caller cannot poison the next graph fit or its budget.
  // With no hard turn addresses, select a real unclaimed leaf locally.
  const independent = {
    ...item,
    topology: { operation: item.topology.operation, graph: item.topology.graph },
  };
  const later = stockExtents(independent, 3.8, 139, undefined, siteStockRegistry([row]));
  expect(later).toBeDefined();
});
it("does not spend a third 31-riser allocation in another building", () => {
  const { row, item } = local(3, 0, 17);
  const other = { ...item, id: "other", floors: 2 };
  const input = {
    size: 48,
    cellSize: 3.8,
    seed: 11,
    style: item.style,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [item],
    links: [],
  };
  const registry = siteStockRegistry([row]);
  expect(siteIssue(input, registry)).toBeUndefined();
  expect(siteIssue({ ...input, items: [item, other] }, registry)).toBe(
    "Stair rehearsal budget exceeded",
  );
});
it("refuses a second landing relabelled as the first, disconnected tread or low crossbar on the far staircase", () => {
  const seed = 115;
  const { row, item } = local(3, 0, seed);
  for (const fault of ["landing", "tread", "beam"] as const) {
    let touched = false;
    const registry = siteStockRegistry([
      {
        ...row,
        build(frame, ...args) {
          const emit = frame.mesh.face.bind(frame.mesh);
          if (!frame.fine)
            frame.mesh.face = (...p) => {
              if (fault === "landing" && p[10] === "stride.1.origin") {
                touched = true;
                p[10] = "stride.0.origin";
              }
              if (p[10] === "stride.1.tread.12" && fault !== "landing") {
                touched = true;
                if (fault === "tread") p[4] = p[4].map(([x, y, z]) => [x, y + 0.035, z]);
                else
                  emit(
                    p[0],
                    "link.crossbar.hard",
                    p[2],
                    p[3],
                    p[4].map(([x, y, z]) => [x, y + 1.1, z]),
                    undefined,
                    undefined,
                    undefined,
                    p[8],
                    true,
                  );
              }
              emit(...p);
            };
          try {
            row.build(frame, ...args);
          } finally {
            frame.mesh.face = emit;
          }
        },
      },
    ]);
    expect(stockExtents(item, 3.8, seed, undefined, registry), fault).toBeUndefined();
    expect(touched, fault).toBe(true);
  }
}, 30000);
