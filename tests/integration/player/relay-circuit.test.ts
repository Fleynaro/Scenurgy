import { assert, expect, it } from "vitest";
import {
  author,
  canonicalJson,
  parseWorldSeed,
  parseLocalId,
  type BoundedGraph,
} from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import { WorldJournal } from "@scenurgy/world";
import {
  buildSiteGeometry,
  siteFlights,
  parcelCells,
  stockExtents,
  siteStockRegistry,
} from "@scenurgy/settlement-pack";
import { restoreSite, siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { rootedSitePack } from "@scenurgy/settlement-pack/specialists/input";
import { residentRooms, stackedRooms } from "@scenurgy/levels-pack/site-stock";
import { installPinnedSiteProviders } from "../../../apps/client/composition/site-installation";
import {
  loadResidentRooms,
  residentRoomsCatalog,
} from "../../../apps/client/composition/site/resident-rooms.edition";
import { sampledRoomsCompanions } from "../../../apps/client/composition/site/sampled-rooms.edition";
import { siteOutputBytes } from "../../../apps/client/compute/site";
import { walkRooms } from "../settlement/room-walk";

const signal = new AbortController().signal;
const uuid = "e5959731-5096-4346-b26e-0006c5509133";
// The only degree-one endpoint is the entrance. The second incidence
// family adds another closed walk on the intermediate floor and requires
// the next stair column to shift. The input contains no bearings or rises.
const links = ["ab", "bc", "cd", "dj", "je", "ef", "eg", "fh", "gh"];
const coupled = [
  "ab",
  "bi",
  "ic",
  "ip",
  "pq",
  "cq",
  "cd",
  "dj",
  "jk",
  "ke",
  "ef",
  "eg",
  "fh",
  "gh",
];
function renamed(s: string, seed: number) {
  return parseLocalId("r" + String((s.charCodeAt(0) * 7 + seed) % 17), "");
}
function connect(arcs = links, seed = 0): BoundedGraph {
  const name = (s: string) => renamed(s, seed);
  const edges = arcs
    .map((s, i) => ({
      id: parseLocalId("link" + String((i * 5 + seed) % 19).padStart(2, "0"), ""),
      from: name(s.slice(0, 1)),
      to: name(s.slice(-1)),
    }))
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  return {
    kind: "graph",
    directed: true,
    nodes: [...new Set(edges.flatMap((e) => [e.from, e.to]))].sort(),
    edges,
  };
}

type Kit = Awaited<ReturnType<typeof loadResidentRooms>>;
async function publish(kit: Kit, plan: BoundedGraph, north = false) {
  const context = allocatePlayerDraft(parseWorldSeed(38017), uuid);
  const root = playerGenesis(context, kit.metadata.lock);
  const journal = new WorldJournal(root);
  const sketch = siteDraft(root, {
    size: 31,
    cellSize: 3.8,
    style: { period: 0.57, richness: 0.62, hue: 186 },
    relief: 0.2,
    vegetation: 0.1,
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [
      {
        id: "host",
        form: "rooms:Interior",
        floors: 3,
        pin: [15, north ? 16 : 14],
        facing: north ? "north" : "south",
      },
      { id: "point", form: "well", pin: [15, north ? 1 : 29] },
      { id: "goods", form: "props:Hamper" },
    ],
    links: [{ from: "host", to: "point", kind: "connect", distance: 1 }],
  });
  const request = canonicalJson({
    ...sketch,
    shapes: { ...sketch.shapes, plan },
    constraints: [
      ...sketch.constraints,
      author.require("circulate", "rooms:circulation", author.ref("host"), author.shape("plan")),
      author.require("serve", "site:servedBy", author.ref("host"), author.ref("goods")),
    ],
  });
  const generation = await siteGeneration(journal, undefined, { installation: kit });
  const result = await generation.handle(request, signal);
  return { journal, root, result };
}
const upgraded = () =>
  installPinnedSiteProviders(
    sampledRoomsCompanions.filter(([ns]) => ns !== "habitat"),
    [stackedRooms, rootedSitePack],
  );
it.each([false, true])(
  "walks a closed circuit beyond two rises without requiring a bent terminal (north: %s)",
  async (north) => {
    const salt = north ? 97 : 0;
    const network = connect(north ? coupled : links, salt);
    const prior = await loadResidentRooms();
    expect(prior.metadata.lock).toBe(residentRoomsCatalog);
    const old = await publish(prior, network, north);
    expect(old.result).toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
    expect(old.journal.head().revision).toBe(0);
    expect(old.journal.commandReceipts(undefined, 1)).toHaveLength(0);
    expect(old.journal.batches(undefined, 1)).toHaveLength(0);
    const kit = await upgraded();
    expect(kit.metadata.lock).not.toBe(residentRoomsCatalog);
    const { journal, root, result } = await publish(kit, network, north);
    expect(result, JSON.stringify(result).slice(0, 500)).toMatchObject({ kind: "Committed" });
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    await expect(restoreSite(cold, undefined, prior)).rejects.toThrow();
    for (const detail of ["far", "near"] as const) {
      const { request, plan, readback } = await restoreSite(cold, undefined, kit, undefined, {
        detail,
        maxBytes: siteOutputBytes,
        signal,
      });
      const hall = plan.placed.find((x) => x.id === "host");
      assert(hall);
      expect(hall).toMatchObject({
        form: "rooms:Relay",
        at: [15, north ? 16 : 14],
        turn: north ? 2 : 0,
        floors: 3,
        topology: { graph: network },
      });
      expect(hall.topology?.selection).toBeUndefined();
      expect(plan.placed.find((p) => p.id === "goods")?.bay?.owner).toBe(hall.id);
      const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
      const proof = readback?.open(request, plan, root.catalog, detail, signal);
      assert(proof);
      proof.accept(0, mesh);
      const bytes = proof.finish(mesh);
      expect(bytes).toBeLessThan(siteOutputBytes);
      expect(plan.placed.find((p) => p.id === "point")?.at).toEqual([15, north ? 1 : 29]);
      // Do not infer which storey a cycle occupies from the two
      // observed flights alone. Read every named floor's actual pivot.
      const heights = new Map<string, number>();
      for (const batch of mesh.batches)
        for (const part of batch.parts) {
          if (part.owner !== hall.id) continue;
          const name = /^cell\.n_([^.]+)\.floor\.deck$/u.exec(part.part)?.[1];
          if (!name) continue;
          const vertex = batch.indices[3 * part.firstFace];
          assert(vertex !== undefined);
          heights.set(name, Number(batch.positions[3 * vertex + 1]));
        }
      expect(heights.size).toBe(network.nodes.length);
      const base = hall.y + 0.09,
        rise = (31 * 53) / 512;
      for (const id of "efgh")
        expect(heights.get(renamed(id, salt))).toBeCloseTo(base + 2 * rise, 5);
      if (north)
        for (const id of "ipqc") expect(heights.get(renamed(id, salt))).toBeCloseTo(base + rise, 5);
      const flights = siteFlights(mesh, plan)?.flights;
      assert(flights);
      expect(flights).toHaveLength(2);
      for (const [level, f] of flights.entries()) {
        expect(f).toMatchObject({
          owner: hall.id,
          count: 31,
          axis: "z",
          direction: north ? 1 : -1,
        });
        expect(f.first[1]).toBeCloseTo(base + level * rise, 5);
        expect(f.rise).toBeCloseTo(53 / 512, 6);
        if (level === 0) expect(f.first[0]).toBeCloseTo(0, 5);
        else expect(Math.abs(f.first[0])).toBeCloseTo(north ? 16 : 8, 5);
      }
      const moves = detail === "near" ? await walkRooms(plan, mesh, hall) : 0;
      if (detail === "near") expect(moves).toBeGreaterThan(2000);
      if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
        console.info("Closed relay", { detail, bytes, moves, bases: flights.map((f) => f.first) });
    }
  },
  45000,
);

const stock = stackedRooms.recipes.find((r) => r.form === "rooms:Relay");
if (!stock) throw Error("Missing relay");
const building = {
  id: "levels",
  form: stock.form,
  ...parcelCells(stock, 3.8),
  entrance: true,
  support: "land",
  floors: 3,
  style: { period: 0.77, richness: 0.48, hue: 334 },
  topology: { operation: "rooms:circulation", graph: connect() },
} as const;

it("does not lend a landing, a clipped drum or extra space to a two-cut graph", () => {
  for (const row of residentRooms.recipes) expect(stackedRooms.recipes).toContain(row);
  const registry = siteStockRegistry([stock]);
  expect(stock.parcel).toMatchObject({ widthM: 39, depthM: 84, minFloors: 3 });
  const narrow = residentRooms.recipes.find((r) => r.form === "rooms:Circulation");
  assert(narrow);
  expect(narrow.parcel?.depthM).toBe(72);
  // Both available bridges meet at b. There is no legal second flight
  // without using the same landing fan twice or breaking the circuit.
  const blocked = {
    ...building,
    topology: {
      operation: building.topology.operation,
      graph: connect(["ab", "bc", "cd", "ce", "df", "ef"]),
    },
  };
  expect(stockExtents(blocked, 3.8, 19, undefined, registry)).toBeUndefined();
  expect(
    stockExtents({ ...building, ...parcelCells(narrow, 3.8) }, 3.8, 19, undefined, registry),
  ).toBeUndefined();
  expect(stockExtents({ ...building, floors: 2 }, 3.8, 19, undefined, registry)).toBeUndefined();
  expect(stockExtents(building, 3.8, 19, undefined, registry)).toBeDefined();
});

it("rejects a real overhead obstruction at the second flight's lower landing on the far stream alone", () => {
  let touched = false;
  const inspected: string[] = [];
  const obstructed = siteStockRegistry([
    {
      ...stock,
      build(frame, ...args) {
        const emit = frame.mesh.face.bind(frame.mesh);
        if (!frame.fine)
          frame.mesh.face = (...p) => {
            emit(...p);
            if (p[10] !== "stride.1.origin") return;
            touched = true;
            // Keep every riser and fan intact. A low ceiling overlapping
            // the arrival cannot be detected by re-counting stepped panels.
            emit(
              p[0],
              "cell.lintel.soffit",
              p[2],
              p[3],
              p[4].map(([x, y, z]) => [x, y + 1.23, z]),
              undefined,
              undefined,
              undefined,
              p[8],
              true,
            );
          };
        try {
          stock.build(frame, ...args);
        } finally {
          frame.mesh.face = emit;
        }
      },
      verify(input, mesh) {
        const ok = stock.verify(input, mesh);
        inspected.push(mesh.detail + ":" + String(ok));
        return ok;
      },
    },
  ]);
  expect(stockExtents(building, 3.8, 19, undefined, obstructed)).toBeUndefined();
  expect(touched).toBe(true);
  expect(inspected).toEqual(["near:true", "far:false"]);
});
