import assert from "node:assert/strict";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { streets } from "@scenurgy/generation-pack/urban";
import { turnHeadEnd } from "@scenurgy/routes-pack/roadway";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { occupies, offset, relative } from "../../../asset-packs/generation/urban/metric";
import { turnHeadContours } from "../../../asset-packs/generation/urban/turn-head";
import { LIMITS, openVectorGeneration, owner, pageBounds, type Bounds, type Context, type Instance, type Page, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { expect, it } from "vitest";

function fixture() {
  const scene = russiaWorldExamples.find((i) => i.map.seed === 23041)?.map;
  if (!scene) throw Error("Missing representative River town drawing");
  return scene;
}
const scene = fixture();

/** @returns A small native packet, with no renderer or mesh mock. */
async function cells(map: VectorMap, pages: readonly Page[]) {
  const solver = openVectorGeneration(map);
  const records = new Map<string, Instance>();
  for (const page of pages) {
    const lod = 1;
    const result = await solver.page({ page, lod });
    expect(result.issues).toEqual([]);
    const stamp = { page, lod, revision: 1, epoch: 1 } as const;
    expect(packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp))).toBeLessThanOrEqual(LIMITS.pageBytes);
    for (const r of result.instances) {
      expect(records.has(r.id)).toBe(false);
      records.set(r.id, r);
      if (hasHead(r)) expect(owner(r.at)).toEqual(page);
    }
  }
  return records;
}

function hasHead(i: Instance) {
  return i.meshes.some((m) => m.surfaces?.some((p) => p.part.includes(".turn-head.")));
}

function local(at: XZ, yaw: number, x: number, z: number) {
  const a = Math.cos(yaw), b = Math.sin(yaw);
  return { x: at.x + a * x + b * z, z: at.z - b * x + a * z };
}

it("closes the actual dry quay terminal while preserving the approach's tyre and pedestrian heights", async () => {
  const rows = await cells(scene, [{ x: 2, z: 1 }]);
  const hub = [...rows.values()].find((i) => i.source === "West-quay-road" &&
    i.at.z > 158 && hasHead(i));
  if (!hub) throw Error("Native turn head should close the terminal in the published River town drawing");
  const grid = new SurfaceGrid({ min: { x: 312, z: 192 }, max: { x: 360, z: 240 } });
  for (const m of hub.meshes) Array.from(grid.add(hub, m));
  const tip = { x: 337, z: 216 };
  const sampled = (x: number, z: number, kind: "road" | "walk", y: number) => {
    const p = local(tip, hub.yaw, x, z);
    const hit = grid.sample(p.x, p.z);
    expect(hit?.kind).toBe(kind);
    expect(hit?.y).toBeCloseTo(y, 4);
  };
  for (let z = -0.8; z < 11.8; z += 0.0625) sampled(0, z, "road", 5.08);
  for (const side of [-1, 1])
    for (let z = -0.7; z < 0.5; z += 0.05) sampled(side * 3.85, z, "walk", 5.23);
  // An open turning bay, not a hidden vehicle spawn or a one-way feeder.
  expect(grid.lanes.every((p) =>
    Math.cos(hub.yaw) * (p.z - tip.z) + Math.sin(hub.yaw) * (p.x - tip.x) <= 0.0001)).toBe(true);
  const kerb = hub.meshes.filter((m) => m.material === "routes:walk")
    .flatMap((m) => [...(m.surfaces ?? [])]).filter((s) => s.part.includes("turn-head"));
  expect(kerb.reduce((n, patch) => n + patch.indexCount, 0)).toBeGreaterThanOrEqual(12 * 6);
}, 22_000);

it("keeps the same original stretch when local finishing is explicitly vetoed", async () => {
  const patch: Context = { ...scene.context, urbanDetail: 0 };
  const rows = await cells({ ...scene, context: patch }, [{ x: 2, z: 1 }]);
  expect([...rows.values()].some((i) => i.source === "West-quay-road" && i.at.z > 158))
    .toBe(true);
  expect([...rows.values()].some(hasHead)).toBe(false);
}, 18_000);


const terminals = [
  { name: "Industrial tram campus", at: { x: 43.820714, z: 116.255485 }, end: "start" },
  { name: "Staggered market junctions", at: { x: -76.057271, z: -37.758693 }, end: "end" },
] as const;

/** @param name - Existing editable district, not an injected road recipe. */
function districtMap(name: string) {
  const map = russiaWorldExamples.find(e => e.name.endsWith(name))?.map;
  if (!map) throw Error(`Missing editable district ${name}`);
  return map;
}

/** @param map - Immutable Director drawing. @param at - Signed terminal to survey.
 * @returns The same page/adjacent-window transport plan the native worker runs. */
function surveyEnd(map: VectorMap, at: XZ) {
  const ready = prepareMap(map);
  const { prepared } = ready;
  assert(prepared, JSON.stringify(ready.issues));
  const tile = (bounds: Bounds) => {
    const map = prepared.featuresFor(bounds), surface = surfaceFor(map);
    return { bounds, map, surface, reservations: caveReservations(map, surface),
      ...(prepared.protectedLand && { protectedLand: prepared.protectedLand }),
      ...(prepared.landUseCovers && { landUseCovers: prepared.landUseCovers }) };
  };
  const box = tile(pageBounds(owner(at)));
  const plan = streets({ ...box, contextAt: prepared.contextAt, transitAt: tile,
    surveyAt: p => tile(pageBounds(owner(p))) }, box.surface);
  assert.deepEqual(plan.issues, []);
  return plan;
}

/** @param p - Measured socket. @returns A small signed collision window. */
function terminalWindow(p: XZ) {
  const x = Math.floor((p.x - 24) / 8) * 8, z = Math.floor((p.z - 24) / 8) * 8;
  return { min: { x, z }, max: { x: x + 48, z: z + 48 } };
}

it.each(terminals)("turns on the physically open flank in $name", async ({ name, at, end }) => {
  const map = districtMap(name), original = surveyEnd(map, at), cropped = terminalWindow(at);
  const selected = original.pieces.flatMap(piece => (piece.route.turnHeads ?? []).flatMap(head => {
    if (typeof head === "string" || turnHeadEnd(head) !== end) return [];
    const ring = turnHeadContours(piece, head);
    if (!ring || Math.hypot(ring.at.x - at.x, ring.at.z - at.z) > .001) return [];
    return [{ piece, head, ring }];
  }));
  expect(selected).toHaveLength(1);
  const match = selected[0];
  assert(match);
  const { piece, head, ring } = match, centered = turnHeadContours(piece, end);
  assert(centered);
  expect(piece.route.links[0]?.width).toBe(10.6);
  expect(Math.abs(head.lateral)).toBeGreaterThan(0);
  expect(original.paved.some(p => p.id !== piece.id && occupies(centered.outer, p.run))).toBe(true);
  expect(original.paved.some(p => p.id !== piece.id && occupies(ring.outer, p.run))).toBe(false);
  // Reversing the feature receipt order or looking from the other owner
  // never changes which side obtains the bulb or who retains the mouth.
  const address = owner(piece.at), peek = surveyEnd({ ...map, features: [...map.features].reverse() }, piece.at);
  expect(peek.pieces.find(p => p.id === piece.id)?.route).toEqual(piece.route);
  const engine = openVectorGeneration(map), yaw = piece.yaw + (end === "start" ? Math.PI : 0);
  for (const lod of [1, 2, 0] as const) {
    const result = await engine.page({ page: address, lod, crop: cropped });
    assert.deepEqual(result.issues, []);
    const installed = result.instances.find(i => i.id === piece.id);
    assert(installed && hasHead(installed));
    expect(installed.params?.width).toBe(10.6);
    const grid = new SurfaceGrid(cropped);
    for (const m of installed.meshes) Array.from(grid.add(installed, m));
    const tread = (x: number, z: number, kind: "road" | "walk", y: number) => {
      const p = offset(ring.at, yaw, x, z), sample = grid.sample(p.x, p.z);
      assert(sample?.kind === kind && Math.abs(sample.y - y) < .002,
        JSON.stringify({ name, lod, x, z, kind, sample }));
    };
    // Both original motor and raised walking sockets are unchanged. Test
    // both tyre paths around the bulb, plus the outer pedestrian band.
    for (let j = -4; j <= 4; j++) for (const side of [-1, 1]) {
      tread(side * 1.8, j * .16, "road", 5.08);
      tread(side * 4.65, j * .16, "walk", 5.23);
    }
    for (let j = 0; j <= 48; j++) {
      const angle = Math.PI * j / 48;
      for (const radius of [4.1, 5.54, 6.86])
        tread(head.lateral - radius * Math.cos(angle), 5.8 + radius * Math.sin(angle),
          radius > 6.2 ? "walk" : "road", radius > 6.2 ? 5.23 : 5.08);
    }
    expect(grid.lanes.every(p => relative(ring.at, yaw, p).z <= .001)).toBe(true);
    const neighbour = owner(ring.at);
    if (neighbour.x !== address.x || neighbour.z !== address.z) {
      const seen = await engine.page({ page: neighbour, lod, crop: cropped });
      assert.deepEqual(seen.issues, []);
      assert(seen.dependencies.some(p => p.x === address.x && p.z === address.z));
      assert(!seen.instances.some(i => i.id === piece.id));
    }
  }
}, 35_000);

it("does not consume an authored green margin or extend toward the adjacent industrial crossing", async () => {
  const { name, at, end } = terminals[0];
  const map = districtMap(name);
  const protectedMap: VectorMap = { ...map, features: [...map.features, {
    kind: "area", role: "field", id: "Preserve-worksite-verge",
    points: [{ x: 49.35, z: 104 }, { x: 55, z: 104 }, { x: 55, z: 114 }, { x: 49.35, z: 114 }],
  }] };
  const plan = surveyEnd(protectedMap, at);
  const road = plan.pieces.find(p => p.classId === "road" && p.route.nodes.some(n => {
    const w = offset(p.at, p.yaw, n.x, n.z);
    return Math.hypot(w.x - at.x, w.z - at.z) < .001;
  }));
  assert(road && !road.route.turnHeads?.some(h => turnHeadEnd(h) === end));
  const result = await openVectorGeneration(protectedMap).page({ page: owner(road.at), lod: 1,
    crop: terminalWindow(at) });
  assert.deepEqual(result.issues, []);
  const retained = result.instances.find(i => i.id === road.id);
  assert(retained && !hasHead(retained));
}, 15_000);
