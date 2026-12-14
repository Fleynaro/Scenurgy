import { assert, expect, it } from "vitest";
import {
  author,
  canonicalJson,
  parseWorldSeed,
  type ConstraintDraft,
  type GenerationDraft,
  type Vec3,
} from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import { WorldJournal } from "@scenurgy/world";
import { profiledRooms, residentRooms } from "@scenurgy/levels-pack/site-stock";
import {
  buildSiteGeometry,
  stockExtents,
  siteStockRegistry,
  siteFlights,
  siteIssue,
  siteRangeBehavior,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import { restoreSite, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { rootedSitePack } from "@scenurgy/settlement-pack/specialists/input";
import { installPinnedSiteProviders } from "../../../apps/client/composition/site-installation";
import { sampledRoomsCompanions } from "../../../apps/client/composition/site/sampled-rooms.edition";
import {
  loadResidentRooms,
  residentRoomsCatalog,
} from "../../../apps/client/composition/site/resident-rooms.edition";
import { siteOutputBytes } from "../../../apps/client/compute/site";
import { siteAuthoring } from "../../../apps/client/player/capabilities/site.player";
import { enterSiteGround } from "../../../apps/client/rendering/site/native-ground";
import { withGalleryGround } from "../settlement/gallery-walk";
import { roomCircuit } from "../settlement/room-walk";

const signal = new AbortController().signal;
const nonce = "45d3b907-764f-440a-8c14-ce3949067139";
const install = () =>
  installPinnedSiteProviders(
    sampledRoomsCompanions.filter(([ns]) => ns !== "habitat"),
    [profiledRooms, rootedSitePack],
  );
const op = "rooms:footprint";
function pin(id: string, name: string, profile: string, width: number, depth: number, unit = "m") {
  return author.require(
    id,
    op,
    author.ref("courts"),
    name,
    profile,
    { value: width, unit },
    { value: depth, unit },
  );
}
// No supplied socket, bearing, flight, room positions or raw installer.
// One graph has a branch beyond the upper landing; the flat one closes a
// loop back to the same fork. Each has an independent free round leaf.
async function source(upper: boolean, extra?: readonly ConstraintDraft[]) {
  const kit = await install(),
    api = siteAuthoring(() => Promise.resolve(kit));
  const context = allocatePlayerDraft(parseWorldSeed(upper ? 78949 : 2448), nonce);
  const root = await api.genesis(context);
  const journal = new WorldJournal(root);
  const sketch: SiteSketch = {
    size: 31,
    cellSize: 3.8,
    style: { period: upper ? 0.85 : 0.25, richness: 0.56, hue: 125 },
    relief: 0.17,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [
      {
        id: "courts",
        form: "rooms:Interior",
        floors: upper ? 2 : 1,
        pin: [15, 15],
        facing: upper ? "west" : "south",
      },
      { id: "pool", form: "well", pin: upper ? [1, 15] : [15, 29] },
    ],
    links: [{ kind: "connect", from: "courts", to: "pool", distance: 1 }],
  };
  const raw = await api.author(context.seed, nonce, new Map([["sketch", canonicalJson(sketch)]]));
  const base = JSON.parse(raw.command) as GenerationDraft;
  const arcs = upper ? ["ra", "rb", "bc", "bd", "de"] : ["gh", "gi", "gj", "hk", "ik"];
  const graph = {
    kind: "graph",
    directed: true,
    nodes: [...new Set(arcs.join(""))].sort(),
    edges: arcs.map((id) => ({ id, from: id.charAt(0), to: id.charAt(1) })),
  };
  const box = upper ? "r" : "g",
    round = upper ? "a" : "j";
  const command = canonicalJson({
    ...base,
    shapes: { ...base.shapes, graph },
    constraints: [
      ...base.constraints,
      ...(extra ?? [
        pin("globe", round, "round", upper ? 4875 : 5200, upper ? 4875 : 5200, "mm"),
        pin("spans", box, "box", upper ? 460 : 505, upper ? 520 : 462, "cm"),
        pin("same", box, "box", upper ? 4.6 : 5.05, upper ? 5.2 : 4.62),
      ]),
      author.require("paths", "rooms:circulation", author.ref("courts"), author.shape("graph")),
    ],
  });
  const accepted = await api.review(context, command);
  const runner = await siteGeneration(journal, undefined, { installation: kit });
  return {
    root,
    journal,
    api,
    accepted,
    context,
    result: await runner.handle(accepted.command, signal),
    box,
    round,
  };
}

/** Inspect the actual world-space floor fans, not a fresh model of the same
 * request. A west-facing house swaps local X and Z. The drum has a chord;
 * the opposite extremum of its 48-sided outline retains the full radius. */
function measure(mesh: SiteGeometry, name: string) {
  const vertices: Vec3[] = [];
  for (const batch of mesh.batches)
    for (const part of batch.parts) {
      if (part.owner !== "courts" || part.part !== "cell.n_" + name + ".floor.deck") continue;
      expect(siteRangeBehavior(batch, part)).toMatchObject({ solid: true, opaque: true });
      for (let i = 0; i < 3 * part.faceCount; i++) {
        const j = 3 * Number(batch.indices[part.firstFace * 3 + i]);
        vertices.push([
          Number(batch.positions[j]),
          Number(batch.positions[j + 1]),
          Number(batch.positions[j + 2]),
        ]);
      }
    }
  const axis = (i: 0 | 2) => vertices.map((v) => v[i]);
  const diam = (i: 0 | 2) => Math.max(...axis(i)) - Math.min(...axis(i));
  const centre = vertices[0];
  assert(centre);
  const distance = Math.max(
    ...vertices.map(([x, , z]) => Math.hypot(x - centre[0], z - centre[2])),
  );
  return {
    x: diam(0),
    z: diam(2),
    diameter: 2 * distance * Math.cos(Math.PI / 48),
    count: vertices.length / 3,
  };
}

it.each([true, false])(
  "holds named SI dimensions through authoring, restore and contact (flight %s)",
  async (upper) => {
    const { result, journal, root, api, accepted, context, box, round } = await source(upper);
    expect(result, canonicalJson(result).slice(0, 560)).toMatchObject({ kind: "Committed" });
    const linked = await api.editFields?.link?.(accepted);
    assert(linked);
    const rebound = await linked.author(context.seed, nonce, linked.fields);
    expect(rebound.hash).toBe(accepted.hash);
    const archived = await loadResidentRooms();
    expect(archived.metadata.lock).toBe(residentRoomsCatalog);
    expect(root.catalog).not.toBe(residentRoomsCatalog);
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    await expect(restoreSite(cold, undefined, archived)).rejects.toThrow();
    // Resolve the exact version independently; never reuse the originating
    // graph solver's closure or an opt-in selected by the checkpoint itself.
    const restored = await install();
    const width = upper ? 4.6 : 5.05,
      depth = upper ? 5.2 : 4.62,
      diameter = upper ? 4.875 : 5.2;
    for (const detail of ["far", "near"] as const) {
      const { request, plan, readback } = await restoreSite(cold, undefined, restored, undefined, {
        detail,
        maxBytes: siteOutputBytes,
        signal,
      });
      const item = request.items.find((i) => i.id === "courts"),
        hall = plan.placed.find((p) => p.id === "courts");
      assert(item?.topology?.footprints && hall);
      expect(hall).toMatchObject({
        form: "rooms:Circulation",
        turn: upper ? 3 : 0,
        at: [15, 15],
        floors: upper ? 2 : 1,
      });
      const topology = item.topology,
        pins = topology.footprints;
      assert(pins);
      expect(pins).toEqual({
        operation: op,
        nodes: [
          { node: round, profile: "round", widthM: diameter, depthM: diameter },
          { node: box, profile: "box", widthM: width, depthM: depth },
        ].sort((a, b) => (a.node < b.node ? -1 : 1)),
      });
      expect(hall.topology).toEqual(topology);
      expect(siteIssue(request, archived.stock)).toBe("Unbound stock graph");
      if (detail === "far") {
        // The receiver cannot invent a station or adopt a non-canonical
        // order, even if its proposed geometry otherwise looks plausible.
        for (const nodes of [
          [...pins.nodes].reverse(),
          pins.nodes.map((pin) => ({ ...pin, node: "ghost" })),
          pins.nodes.map((pin) => ({ ...pin, widthM: Infinity })),
          pins.nodes.map((pin) => ({ ...pin, orientation: "east" })),
        ]) {
          const invalid = { ...item, topology: { ...topology, footprints: { ...pins, nodes } } };
          expect(
            siteIssue(
              { ...request, items: request.items.map((i) => (i === item ? invalid : i)) },
              restored.stock,
            ),
          ).toBe("Invalid stock graph");
        }
      }
      const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, restored.stock);
      const proof = readback?.open(request, plan, root.catalog, detail, signal);
      assert(proof);
      proof.accept(0, mesh);
      const bytes = proof.finish(mesh);
      expect(bytes).toBeLessThan(siteOutputBytes);
      const plain = measure(mesh, box),
        disk = measure(mesh, round);
      expect(plain.count).toBe(4);
      expect(Math.abs(plain.x - (upper ? depth : width))).toBeLessThan(0.00003);
      expect(Math.abs(plain.z - (upper ? width : depth))).toBeLessThan(0.00003);
      expect(disk.count).toBeGreaterThanOrEqual(24);
      expect(Math.abs(disk.diameter - diameter)).toBeLessThan(0.00003);
      if (upper) expect(siteFlights(mesh, plan)?.flights.map((f) => f.count)).toEqual([31]);

      // A still walkable building with another plausible footprint is not
      // a valid witness. Neither tier may borrow the other reader's result.
      if (detail === "near") {
        const row = profiledRooms.recipes.find((r) => r.form === item.form);
        assert(row);
        const observed: string[] = [];
        const stock = siteStockRegistry([
          {
            ...row,
            verify(input, actual) {
              const ok = row.verify(input, actual);
              const changed = [box, round].map((id) => {
                const nodes = pins.nodes.map((p) =>
                  p.node !== id
                    ? p
                    : {
                        ...p,
                        widthM: p.widthM === 5.2 ? 5.19 : p.widthM + 0.01,
                        ...(p.profile === "round" && {
                          depthM: p.depthM === 5.2 ? 5.19 : p.depthM + 0.01,
                        }),
                      },
                );
                const wrong = {
                  ...input,
                  topology: { ...topology, footprints: { operation: op, nodes } },
                };
                return row.verify(wrong, actual);
              });
              observed.push([actual.detail, ok, ...changed].join(":"));
              return ok;
            },
          },
        ]);
        expect(stockExtents(item, request.cellSize, request.seed, undefined, stock)).toBeDefined();
        expect(observed).toEqual(["near:true:false:false", "far:true:false:false"]);
      }
      if (upper && detail === "near") {
        const circuit = roomCircuit(plan, mesh, hall, true);
        const visits = await withGalleryGround(plan, mesh, (ground, surfaces) => {
          expect(enterSiteGround(plan, ground)?.pose.support).toBe("survey:land");
          return circuit.run(ground, surfaces);
        });
        expect(visits.blocked).toBe(3);
        if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
          console.info("Profiled circuit", { bytes, plain, disk, visits });
      }
    }
  },
  45000,
);

it("never weakens conflicting, elliptical, foreign or oversized pins to a default shape", async () => {
  for (const demands of [
    [pin("a", "a", "round", 5, 5), pin("b", "a", "round", 5.000001, 5.000001)],
    [pin("a", "a", "round", 5, 5.000001)],
    [pin("a", "gone", "box", 4.8, 4.9)],
    [pin("a", "a", "box", 5.200001, 5)],
    [pin("a", "r", "round", 5, 5)],
  ]) {
    const { journal, result } = await source(true, demands);
    expect(result, canonicalJson(result).slice(0, 500)).toMatchObject({ kind: "Unresolved" });
    expect(journal.head().revision).toBe(0);
    expect(journal.commandReceipts(undefined, 1)).toHaveLength(0);
    expect(journal.batches(undefined, 1)).toHaveLength(0);
  }
  const previous = residentRooms.recipes.find((r) => r.form === "rooms:Circulation");
  expect(previous?.graphFootprint).toBeUndefined();
  expect(previous?.version).toBe("1.12.0");
}, 30000);
