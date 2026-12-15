import { expect, it } from "vitest";
import {
  openVectorGeneration,
  pageBounds,
  validateMap,
  type VectorMap,
  type XZ,
} from "@scenurgy/generation-pack";
import { streets } from "@scenurgy/generation-pack/urban";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { urbanExamples } from "../../apps/client/generation/urban-examples";

/** @param map - Editable drawing or a town with no authored tram.
 * @returns Physical endpoints collected independently across signed page
 * owners. IDs are not evidence that two pieces are actually connected. */
function graph(map: VectorMap) {
  const layer = surfaceFor(map),
    seen = new Map<string, string>();
  const adjacent = new Map<string, Set<string>>(),
    bearings = new Map<string, number[]>(),
    ends = new Set<string>();
  const faults = new Set<string>(),
    mismatch = new Set<string>();
  for (let i = 0; i < 81; i++) {
    const page = { x: (i % 9) - 4, z: Math.floor(i / 9) - 4 };
    const plan = streets({ map, bounds: pageBounds(page), reservations: [] }, layer);
    for (const issue of plan.issues) faults.add(issue.message);
    for (const { id, route, yaw, at } of plan.pieces)
      for (const t of route.tram ?? []) {
        const identity = id + "@" + t.id,
          record = JSON.stringify(t);
        if (seen.has(identity)) {
          if (seen.get(identity) !== record) mismatch.add(identity);
          continue;
        }
        seen.set(identity, record);
        const point = (v: XZ) => {
          const x = at.x + v.x * Math.cos(yaw) + v.z * Math.sin(yaw);
          const z = at.z + v.z * Math.cos(yaw) - v.x * Math.sin(yaw);
          return t.id + "@" + String(Math.round(x * 1e4)) + ":" + String(Math.round(z * 1e4));
        };
        const a = point(t.a),
          b = point(t.b);
        if (t.terminalA) ends.add(a);
        if (t.terminalB) ends.add(b);
        const connect = (start: string, end: string, p: XZ, q: XZ) => {
          const n = adjacent.get(start) ?? new Set<string>();
          n.add(end);
          adjacent.set(start, n);
          const angles = bearings.get(start) ?? [];
          angles.push(yaw + (t.bend ? Math.atan2(-p.x, -p.z) : Math.atan2(q.x - p.x, q.z - p.z)));
          bearings.set(start, angles);
        };
        connect(a, b, t.a, t.b);
        connect(b, a, t.b, t.a);
      }
  }
  expect([...faults]).toEqual([]);
  expect([...mismatch]).toEqual([]);
  const visited = new Set<string>();
  let components = 0;
  for (const [start, neighbors] of adjacent) {
    if (!visited.has(start)) {
      components++;
      const pending = new Set([start]);
      for (const p of pending) {
        visited.add(p);
        for (const next of adjacent.get(p) ?? []) pending.add(next);
      }
    }
    expect(neighbors.size).toBe(ends.has(start) ? 1 : 2);
    if (neighbors.size === 2) {
      const [a, b] = bearings.get(start) ?? [];
      // Opposing tangents at all joins imply both outside and inside
      // rails meet too; touching centreline points alone are insufficient.
      expect(Math.cos(Number(a) - Number(b))).toBeCloseTo(-1, 6);
    }
  }
  return { components, terminals: ends.size, stations: adjacent.size };
}

it("closes both an editable market circuit and generated collector circuits across all owners", () => {
  const ring = urbanExamples.find((e) => e.map.features.some((f) => f.id === "Market-ring"))?.map;
  if (!ring) throw Error("Missing market tram drawing");
  expect(validateMap(ring).issues).toEqual([]);
  const town: VectorMap = {
    version: 1,
    seed: 231,
    mode: "exterior",
    features: [
      {
        kind: "area",
        id: "Central",
        role: "city",
        points: [
          { x: -610, z: -610 },
          { x: 610, z: -610 },
          { x: 610, z: 610 },
          { x: -610, z: 610 },
        ],
      },
    ],
  };
  for (const map of [ring, town, { ...town, seed: 55 }]) {
    const network = graph(map);
    expect(network.stations).toBeGreaterThan(28);
    expect(network).toMatchObject({ components: 1, terminals: 0 });
  }
}, 15000);

it("builds two reversing crossovers only at open terminals, not at streamed seams", async () => {
  const map: VectorMap = {
    version: 1,
    mode: "exterior",
    seed: 213,
    features: [
      {
        kind: "line",
        role: "tram",
        id: "Line",
        points: [
          { x: -218, z: 12 },
          { x: 202, z: 12 },
        ],
        width: 14,
      },
    ],
  };
  expect(graph(map)).toMatchObject({ components: 1, terminals: 2 });
  const world = openVectorGeneration(map);
  const terminus: string[] = [];
  let crossovers = 0;
  for (const x of [1, -1, -2, 0]) {
    const page = await world.page({ page: { x, z: 0 }, lod: 1 });
    expect(page.issues).toEqual([]);
    for (const i of page.instances)
      if (i.params?.tram) {
        crossovers += Number(i.params.tramTurnbacks);
        if (i.params.tramTerminals) {
          terminus.push(i.id);
          expect(i.meshes.some((m) => m.surfaces?.some((s) => s.part.includes(".switch.")))).toBe(
            true,
          );
        }
      }
  }
  expect(terminus).toHaveLength(2);
  expect(crossovers).toBe(2);
}, 15000);
