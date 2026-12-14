import { expect, it } from "vitest";
import { canonicalJson, parseLocalId, type BoundedGraph } from "@scenurgy/contracts";
import rooms, {
  legacyRoomsV15,
  planInteriorStations,
  residentRooms,
  sampledRooms,
} from "@scenurgy/levels-pack/site-stock";
import {
  parcelCells,
  siteIssue,
  siteStockRegistry,
  solveSite,
  stockExtents,
  type SiteRequest,
} from "@scenurgy/settlement-pack";

/** @param mask - Independent omissions among eight possible transverse links.
 * @param chars - Local label width, still within the pack's syntax limit.
 * @returns A known realizable directed graph. Construct a spine and five
 * continuous strips, then independently add chords. Discard coordinates and
 * permute every identity before giving the solver just the obligations. */
function strips(mask: number, chars = 3): BoundedGraph {
  const name = (n: number) =>
    parseLocalId("c" + String((n * 7 + mask * 11) % 15).padStart(chars - 1, "0"), "");
  const edges: BoundedGraph["edges"][number][] = [];
  function link(i: number, j: number) {
    edges.push({
      id: parseLocalId("e" + String(edges.length).padStart(chars - 1, "0"), ""),
      from: name(i),
      to: name(j),
    });
  }
  link(2, 1);
  link(2, 3);
  link(1, 0);
  link(3, 4);
  for (let i = 0; i < 10; i++) link(i, i + 5);
  for (let i = 0; i < 8; i++) {
    const p = 5 + i + Math.floor(i / 4);
    if (mask & (1 << i)) link(p, p + 1);
  }
  return {
    kind: "graph",
    directed: true,
    nodes: Array.from({ length: 15 }, (_, i) => name(i)).sort(),
    edges,
  };
}
it("retains a distinct physical station for each room under all 256 subsets of eight extra links", () => {
  for (let m = 0; m < 256; m++) {
    const graph = strips(m);
    const layout = planInteriorStations(graph, 90213 + m, 1);
    expect(layout.cells.size).toBe(15);
    expect(layout.cells.get(layout.root)?.every((v) => v === 0)).toBe(true);
    const addresses = new Set<string>();
    for (const [x, z] of layout.cells.values()) {
      if (!Number.isInteger(x) || Math.abs(x) > 2 || !Number.isInteger(z) || z > 0 || z < -2)
        throw Error("Outside parcel");
      addresses.add(String(x) + "/" + String(z));
    }
    expect(addresses.size).toBe(graph.nodes.length);
    for (const edge of graph.edges) {
      const a = layout.cells.get(edge.from),
        b = layout.cells.get(edge.to);
      if (!a || !b || Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1)
        throw Error("Missed connection in variant " + String(m));
    }
  }
});

const recipe = rooms.recipes.find((r) => r.graphOperation);
const old = legacyRoomsV15.recipes.find((r) => r.graphOperation);
if (!recipe || !old) throw Error("Missing station policies");
const style = { period: 0.81, richness: 0.37, hue: 245 };
const item = {
  id: "paths",
  form: recipe.form,
  topology: { operation: "rooms:circulation", graph: strips(255) },
  ...parcelCells(recipe, 3),
  floors: 1,
  support: "land",
  entrance: true,
  style,
} as const;
const request: SiteRequest = {
  size: 31,
  cellSize: 3,
  seed: 4591,
  style,
  relief: 0,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  samples: [],
  items: [item],
  links: [],
};

it("binds capacities to the selected recipe without widening historical pins or the shared packet", () => {
  const registry = siteStockRegistry([recipe]);
  const archive = siteStockRegistry([old]);
  expect(siteIssue(request, registry)).toBeUndefined();
  expect(siteIssue(request, archive)).toBe("Unbound stock graph");
  expect(stockExtents(item, 3, request.seed, undefined, archive)).toBeUndefined();
  for (const change of [
    { graphNodeLimit: 17 },
    { graphEdgeLimit: 25 },
    { graphNodeLimit: 1.5 },
    { graphEdgeLimit: -1 },
  ])
    expect(() => siteStockRegistry([{ ...recipe, ...change }])).toThrow(
      "Invalid stock graph limits",
    );
  expect(() => siteStockRegistry([{ ...old, graphNodeLimit: 15 }])).toThrow(
    "Invalid stock graph limits",
  );
  const large = { ...item.topology, graph: strips(255, 20) };
  expect(canonicalJson(large).length).toBeGreaterThan(1536);
  expect(siteIssue({ ...request, items: [{ ...item, topology: large }] }, registry)).toBe(
    "Invalid stock graph",
  );
  expect(
    stockExtents({ ...item, topology: large }, 3, request.seed, undefined, registry),
  ).toBeUndefined();
  const count = Math.floor(6144 / canonicalJson(item.topology).length);
  const repeat = (n: number) => ({
    ...request,
    items: Array.from({ length: n }, (_, i) => ({ ...item, id: "paths" + String(i) })),
  });
  expect(siteIssue(repeat(count), registry)).toBeUndefined();
  expect(siteIssue(repeat(count + 1), registry)).toBe("Invalid stock graph");
});

it("fits all 15 rooms and 22 passages inside the existing reserve with both native proofs", () => {
  const details: string[] = [];
  let probes = 0,
    surfaces = 0;
  const stock = siteStockRegistry([
    {
      ...recipe,
      verify(input, mesh) {
        const ok = recipe.verify(input, mesh);
        if (ok) details.push(mesh.detail);
        return ok;
      },
    },
  ]);
  const bounds = stockExtents(
    item,
    request.cellSize,
    request.seed,
    () => {
      probes++;
    },
    stock,
    () => {
      surfaces++;
    },
  );
  if (!bounds) throw Error("Full station plan was not physically verified");
  expect(details).toEqual(["near", "far"]);
  for (const axis of [0, 2] as const) {
    const half = (request.cellSize * (axis === 0 ? item.width : item.depth)) / 2;
    expect(Math.max(-bounds.min[axis], bounds.max[axis])).toBeLessThanOrEqual(half);
  }
  expect(surfaces).toBeGreaterThan(0);
  expect(probes).toBeGreaterThan(surfaces);
  // This dense, highly constrained case needs less than 1,024 domain
  // revisions and trials per tier on average, not an exhaustive scan.
  expect(probes - surfaces).toBeLessThan(2048);
});

it("charges failed station choices to the same delivery, preserving both budget exits before triangulation", () => {
  const snapshot = canonicalJson(request);
  for (const local of [false, true]) {
    const trace: string[] = [];
    const stock = siteStockRegistry([
      {
        ...recipe,
        build(frame, input, width, depth, seed, access, debit) {
          if (!debit) throw Error("Missing shared meter");
          const tick: typeof debit = (phase) => {
            trace.push(phase);
            debit(phase);
          };
          if (local) {
            // A separately bounded caller has room for the entrance only.
            // This must not turn into a rejected layout or a cheaper recipe.
            planInteriorStations(item.topology.graph, seed, input.floors, tick, 1);
            throw Error("Unexpected local completion");
          }
          recipe.build(frame, input, width, depth, seed, access, tick);
        },
      },
    ]);
    const run = () => solveSite(request, { stock, maxWork: local ? 10000 : 12 });
    expect(run()).toMatchObject({ kind: "Unresolved", reason: "BudgetExceeded" });
    expect(trace).toContain("trial");
    expect(trace.includes("exhausted")).toBe(local);
    const first = trace.splice(0);
    expect(run()).toMatchObject({ kind: "Unresolved", reason: "BudgetExceeded" });
    expect(trace).toEqual(first);
    expect(canonicalJson(request)).toBe(snapshot);
  }
});

it("keeps both stair fan bearings rectangular without changing the tree, its root or flat profiles", () => {
  const row = residentRooms.recipes.find((r) => r.form === recipe.form);
  if (!row) throw Error("Missing measured plain graph");
  expect(recipe.version).toBe("1.6.0");
  expect(recipe.stepsPerStorey).toBeUndefined();
  expect(sampledRooms.recipes.find((r) => r.form === recipe.form)).toBe(recipe);
  for (const prior of sampledRooms.recipes.filter((r) => r !== recipe))
    expect(residentRooms.recipes).toContain(prior);
  const [a, b, c] = ["source", "one", "two"].map((id) => parseLocalId(id, ""));
  if (!a || !b || !c) throw Error("Empty fixture");
  const graph: BoundedGraph = {
    kind: "graph",
    directed: true,
    nodes: [a, b, c].sort(),
    edges: [b, c].map((to, i) => ({ from: a, to, id: parseLocalId("arm" + String(i), "") })),
  };
  const home = { ...item, topology: { ...item.topology, graph }, floors: 2 };
  const read = (candidate: typeof row, seed: number, floors: number) => {
    const fans: string[][] = [];
    const set = siteStockRegistry([
      {
        ...candidate,
        verify(input, mesh) {
          if (!candidate.verify(input, mesh)) return false;
          const cells = mesh.batches
            .flatMap((batch) =>
              batch.parts.flatMap((part) => {
                if (!part.part.startsWith("cell.n_") || !part.part.endsWith(".floor.deck"))
                  return [];
                const pivot = batch.indices[3 * part.firstFace];
                if (pivot === undefined) throw Error("Unindexed fan");
                const y = Number(batch.positions[3 * pivot + 1]);
                return [
                  [
                    part.part,
                    y > 1 ? "upper" : "grade",
                    part.faceCount === 4 ? "rect" : "round",
                  ].join("/"),
                ];
              }),
            )
            .sort();
          fans.push(cells);
          return true;
        },
      },
    ]);
    expect(stockExtents({ ...home, floors }, 3, seed, undefined, set)).toBeDefined();
    expect(fans).toHaveLength(2);
    expect(fans[0]).toEqual(fans[1]);
    const seen = fans[0];
    if (!seen) throw Error("Missing delivery");
    expect(seen).toHaveLength(3);
    return seen;
  };
  let fixed = 0;
  for (let seed = 207; seed < 215; seed++) {
    const oldFans = read(recipe, seed, 2),
      updated = read(row, seed, 2);
    expect(updated.filter((x) => x.endsWith("/upper/rect"))).toHaveLength(1);
    expect(updated.filter((x) => x.endsWith("/grade/round"))).toHaveLength(1);
    const rooms = (xs: readonly string[]) => xs.map((x) => x.slice(0, x.lastIndexOf("/")));
    expect(rooms(updated)).toEqual(rooms(oldFans));
    if (oldFans.some((x) => x.endsWith("/upper/round"))) fixed++;
    else expect(updated).toEqual(oldFans);
  }
  expect(fixed).toBeGreaterThan(0);
  expect(fixed).toBeLessThan(8);
  expect(read(row, 207, 1)).toEqual(read(recipe, 207, 1));

  const registry = siteStockRegistry([row]);
  // The same 15-room, 22-link one-floor packet remains valid. Neither
  // its loop count nor its stock role allocates an unrequested flight.
  expect(stockExtents(item, 3, request.seed, undefined, registry)).toBeDefined();
  const copies = (n: number) => ({
    ...request,
    items: Array.from({ length: n }, (_, i) => ({ ...home, id: "home" + String(i) })),
  });
  expect(siteIssue(copies(2), registry)).toBeUndefined();
  expect(siteIssue(copies(3), registry)).toBe("Stair rehearsal budget exceeded");
  if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
    console.info("Free circular transfers", fixed);
}, 45000);
