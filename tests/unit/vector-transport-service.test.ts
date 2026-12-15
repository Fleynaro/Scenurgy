import { expect, it } from "vitest";
import {
  openVectorGeneration,
  pageBounds,
  type VectorMap,
  type XZ,
} from "@scenurgy/generation-pack";
import { streets } from "@scenurgy/generation-pack/urban";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
// Use independent metre probes rather than the planner's own occupancy
// predicate. A quadratic hub can leave the chord between its sockets.
const offset = (p: XZ, yaw: number, x: number, z: number) => ({
  x: p.x + x * Math.cos(yaw) + z * Math.sin(yaw),
  z: p.z + z * Math.cos(yaw) - x * Math.sin(yaw),
});
const distance = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z);
const heading = (a: XZ, b: XZ) => Math.atan2(b.x - a.x, b.z - a.z);
const turn = (a: number, b: number) => Math.acos(Math.cos(a - b));
function enters(loop: XZ[], a: XZ, b: XZ, control: XZ, radius: number) {
  const count = Math.ceil(distance(a, control) + distance(control, b));
  for (let n = 0; n <= count; n++) {
    const t = n / count,
      u = 1 - t;
    const x = a.x * u * u + control.x * 2 * t * u + b.x * t * t,
      z = a.z * u * u + control.z * 2 * t * u + b.z * t * t;
    let inside = false;
    for (const [i, p] of loop.entries()) {
      const q = loop[(i + 1) % loop.length];
      if (!q) continue;
      const dx = q.x - p.x,
        dz = q.z - p.z;
      if (z < p.z !== z < q.z && x < p.x + ((z - p.z) * dx) / dz) inside = !inside;
      const along = Math.min(
        1,
        Math.max(0, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz)),
      );
      if (Math.hypot(x - p.x - along * dx, z - p.z - along * dz) < radius) return true;
    }
    if (inside) return true;
  }
  return false;
}
function city(
  seed: number,
  z = 610,
  features: VectorMap["features"] = [],
  density = 0.9,
): VectorMap {
  return {
    version: 1,
    mode: "exterior",
    seed,
    context: { density },
    features: [
      {
        kind: "area",
        role: "city",
        id: "Central",
        points: [
          { x: -610, z: -z },
          { x: 610, z: -z },
          { x: 610, z },
          { x: -610, z },
        ],
      },
      ...features,
    ],
  };
}
const bay = [
  { x: -635, z: -130 },
  { x: -259, z: -108 },
  { x: -25, z: -26 },
  { x: 46, z: 35 },
  { x: -26, z: 128 },
  { x: -91, z: 243 },
  { x: -610, z: 230 },
];
const reserve = [
  { x: -156, z: -178 },
  { x: -180, z: 110 },
  { x: 35, z: 211 },
  { x: 162, z: 60 },
  { x: 84, z: -179 },
];
const waterfront = city(927, 610, [{ id: "Bay", kind: "area", role: "lake", points: bay }]);
const barred = city(992, 610, [
  { id: "Reserve", kind: "area", role: "district", points: reserve, context: { density: 0 } },
]);

/** A genuine road course has coincident ends and a continuous sequence of
 * stations. A plausible-looking shape is not enough if the page in between
 * never projects the corresponding rails. */
function survey(map: VectorMap, obstacle: XZ[] = [], reverse = false) {
  const surface = surfaceFor(map);
  const records = new Map<string, string>(),
    ports = new Map<string, number>();
  const unique = new Set<string>(),
    plans = new Map<string, string>();
  let t = 0,
    through = 0,
    turns = 0,
    ends = 0,
    diagonals = 0;
  const faults = new Set<string>();
  const route: [number, number, string, string][] = [];
  for (let i = 0; i < 64; i++) {
    const k = reverse ? 63 - i : i;
    const bounds = pageBounds({ x: (k % 8) - 4, z: Math.floor(k / 8) - 4 });
    const plan = streets({ map, bounds, reservations: [] }, surface);
    for (const issue of plan.issues) faults.add(issue.message);
    for (const piece of plan.pieces) {
      const { id, at, route: r, yaw } = piece;
      if (!unique.has(id)) {
        unique.add(id);
        if (piece.classId === "junction") {
          if (r.links.length === 3) t++;
          if (r.links.length === 4) through++;
        }
        if (piece.id.includes("boulevard")) diagonals++;
      }
      const project = (p: XZ) => offset(at, yaw, p.x, p.z);
      for (const leg of r.tram ?? []) {
        const a = project(leg.a),
          b = project(leg.b);
        const key = (p: XZ) => [Math.round(p.x * 1e4), Math.round(p.z * 1e4)].join("/");
        const record = JSON.stringify([leg, at, yaw]);
        if (records.has(id)) {
          if (records.get(id) !== record) faults.add(id);
          continue;
        }
        records.set(id, record);
        if (obstacle.length && enters(obstacle, a, b, at, leg.width / 2)) faults.add(id);
        if (leg.bend && turn(heading(a, at), heading(at, b)) > 0.5) turns++;
        for (const p of [key(a), key(b)]) ports.set(p, (ports.get(p) ?? 0) + 1);
        if (leg.terminalA) ends++;
        if (leg.terminalB) ends++;
        route.push([leg.start, leg.end, key(a), key(b)]);
      }
    }
    for (const site of plan.depots) {
      const gate = offset(site.at, site.yaw, 0, -17);
      expect(distance(gate, site.siding.b)).toBeLessThan(1e-6);
      plans.set(site.id, [Math.round(gate.x * 1e4), Math.round(gate.z * 1e4)].join("/"));
    }
  }
  expect([...faults]).toEqual([]);
  expect([...ports.values()].filter((v) => v === 1)).toHaveLength(ends);
  expect([...ports.values()].every((v) => v <= 2)).toBe(true);
  for (const gate of plans.values()) expect(ports.get(gate)).toBe(1);
  route.sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1],
      b = route[i];
    if (a && b) {
      expect(a[3]).toBe(b[2]);
    }
  }
  return { t, through, turns, ends, diagonals, depots: plans.size, records: [...records].sort() };
}
it("varies topological turns, street hierarchy and shape rather than scaling a canned ring", () => {
  const reports = [survey(city(231)), survey(city(55)), survey(city(39))];
  for (const r of reports) {
    expect(r.diagonals).toBeGreaterThan(0);
    expect(r.t).toBeGreaterThan(5);
    expect(r.through).toBeGreaterThan(5);
    expect(r.records.length).toBeGreaterThan(15);
  }
  expect(new Set(reports.map((r) => r.turns)).size).toBe(3);
  expect(reports.map((r) => r.ends)).toEqual([0, 0, 2]);
  expect(reports[2]?.depots).toBe(1);
}, 15000);
it("follows actual streets around a bay or excluded parcel; narrow and sparse cities need no fake closure", () => {
  const water = survey(waterfront, bay);
  expect(water.records.length).toBeGreaterThan(8);
  expect(survey(waterfront, bay, true)).toEqual(water);
  expect(survey(barred, reserve).records.length).toBeGreaterThan(8);
  expect(survey(city(721, 312)).ends).toBe(2);
  expect(survey(city(231, 610, [], 0.2)).records).toEqual([]);
}, 15000);
it.each([2, 1, 0] as const)(
  "LOD %i resolves the shed, service ID and lead on the same real owner after a cold open",
  async (lod) => {
    const map = city(39),
      surface = surfaceFor(map);
    const page = { x: 3, z: -4 };
    const plan = streets({ map, bounds: pageBounds(page), reservations: [] }, surface);
    const site = plan.depots[0];
    if (!site) throw Error("Missing depot on open service");
    const world = openVectorGeneration(map);
    {
      const packet = await world.page({ page, lod });
      expect(packet.issues).toEqual([]);
      const shed = packet.instances.find((i) => i.classId === "tram-depot");
      expect(shed?.params).toMatchObject({ tramCorridor: site.line, lead: site.siding.id });
      expect(shed?.params?.foundation).toBe(0.13);
      expect(shed?.at).toMatchObject(site.at);
      expect(shed?.meshes.length).toBeGreaterThan(0);
    }
  },
  15000,
);
