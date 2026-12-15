import {
  LIMITS, openVectorGeneration, owner, type Instance, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
// eslint-disable-next-line no-restricted-imports -- Check signed walking geometry without exposing private planner APIs.
import { parkCourses, parkLayout } from "../../../asset-packs/generation/urban/park-walk-paving";
// eslint-disable-next-line no-restricted-imports -- Share only the surveyed curve type in this integration test.
import type { AccessCurve } from "../../../asset-packs/generation/urban/quay-access-paving";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { expect, it } from "vitest";

function drawing() {
  const base = russiaWorldExamples.find((i) => i.map.seed === 23041)?.map;
  if (!base) throw Error("Missing authored park example");
  return base;
}
const scene = drawing();
const page = { x: 2, z: 1 };
const stable = { page, lod: 1 as const, revision: 1, epoch: 1 };

async function build(map: VectorMap) {
  const result = await openVectorGeneration(map).page(stable);
  expect(result.issues).toEqual([]);
  expect(packetBytes(readPacket({ result, elapsedMs: 0, stamp: stable }, stable))).toBeLessThanOrEqual(LIMITS.pageBytes);
  const ids = new Set<string>();
  for (const r of result.instances) {
    expect(ids.has(r.id)).toBe(false);
    ids.add(r.id);
  }
  return result.instances;
}
const isWalk = (i: Instance) => i.source === "River-park" && i.params?.layout === parkLayout;
const point = (o: XZ, yaw: number, x: number, z: number): XZ => ({
  x: o.x + Math.cos(yaw) * x + Math.sin(yaw) * z,
  z: o.z - Math.sin(yaw) * x + Math.cos(yaw) * z,
});

/** @param path - One native park occurrence. @returns Its real retaining roads,
 * not a route inferred from a nearby label or a shaded portion of the terrain. */
function hostsOf(path: Instance, rows: readonly Instance[]) {
  const parsed: unknown = JSON.parse(path.id);
  if (!Array.isArray(parsed)) throw Error("Missing park address");
  const first: unknown = parsed[3], second: unknown = parsed[5];
  if (typeof first !== "string" || typeof second !== "string")
    throw Error("Missing measured road sockets");
  const hosts = [rows.find((i) => i.id === first), rows.find((i) => i.id === second)];
  if (!hosts[0] || !hosts[1]) throw Error("Park path is missing a receiving owner");
  return [hosts[0], hosts[1]] as const;
}

it("makes a real graded gravel shortcut to both footways and seats people outside its clear band", async () => {
  const rows = await build(scene);
  const path = rows.find(isWalk);
  if (!path?.params) throw Error("Missing deliberate park path");
  expect(owner(path.at)).toEqual(page);
  const hosts = hostsOf(path, rows);
  expect(hosts.map((i) => i.source).sort()).toEqual(["River-town", "West-quay-road"]);
  const q = path.params, curve: AccessCurve = [
    {x:Number(q.ax),z:Number(q.az)}, {x:Number(q.bx),z:Number(q.bz)},
    {x:Number(q.cx),z:Number(q.cz)}, {x:Number(q.dx),z:Number(q.dz)},
  ];
  const side = q.side, phase = q.parkStation;
  if ((side !== -1 && side !== 1) || typeof phase !== "number") throw Error("Rest bay missing");
  const courses = parkCourses(curve, side, phase);
  expect(courses).toHaveLength(13);
  const grid = new SurfaceGrid({min:{x: 280,z: 160},max:{x: 360,z: 240}});
  for (const i of [...hosts, path])
    for (const mesh of i.meshes) Array.from(grid.add(i, mesh));
  function sample(p: XZ, y: number, round = 2) {
    const contact = grid.sample(p.x,p.z);
    expect(contact?.kind).toBe("walk");
    expect(contact?.y).toBeCloseTo(y,round);
  }
  for (const [i,a] of courses.entries()) {
    sample(point(path.at,path.yaw,a.x,a.z),path.at.y+a.y);
    const b = courses[i === 0 ? 1 : i - 1];
    if (!b || (i !== 0 && i !== courses.length - 1)) continue;
    const length = Math.hypot(a.x-b.x,a.z-b.z);
    for (const t of [0.03,0.18,0.42]) {
      const p = point(path.at,path.yaw,a.x+t*(a.x-b.x)/length,a.z+t*(a.z-b.z)/length);
      sample(p,5.23,3);
    }
  }
  const bench = rows.find((r) => r.id === path.id + ":bench");
  if (!bench) throw Error("Accepted seat did not resolve");
  expect(bench.params?.shell).toBe("wood");
  expect(bench.params?.gap).toBe(0);
  expect(bench.meshes.some(m => m.stock === "timber" && (m.surfaces ?? []).some(s => s.part.startsWith("deck.") && s.part.includes(".seat.")))).toBe(true);
  const b = courses[phase];
  if (!b) throw Error("No bearing course for the seat");
  for (const m of bench.meshes) {
    for (let j = 0; j < m.positions.length; j += 3) {
      if (Number(m.positions[j + 1]) > 0.022) continue;
      const w = point(bench.at,bench.yaw,Number(m.positions[j]),Number(m.positions[j + 2]));
      sample(w,bench.at.y);
      expect(side * ((w.x-path.at.x-b.x)*b.side.x + (w.z-path.at.z-b.z)*b.side.z))
        .toBeGreaterThan(1.20);
    }
  }
}, 25_000);

it("needs explicit permission in the field and a real sidewalk on both roads", async () => {
  const quiet = await build({...scene,context:{...scene.context,urbanDetail:0}});
  expect(quiet.some(isWalk)).toBe(false);
  const inherited = await build({...scene,context:{...scene.context,parkPaths:1},
    features:scene.features.map((f) => f.id === "River-park" ? {...f,context:{plantCover:0.48,cultivation:0}} : f)});
  expect(inherited.some(isWalk)).toBe(false);
  const narrowed = await build({...scene,features:scene.features.map((f) =>
    f.kind === "line" && f.id === "West-quay-road" ? {...f,width:5} : f)});
  expect(narrowed.some((i) => i.source === "West-quay-road" && i.params?.width === 5)).toBe(true);
  expect(narrowed.some(isWalk)).toBe(false);
}, 30_000);

it("does not cross an authored zero that overrides the adjacent park", async () => {
  // This local edit overlaps the middle of the accepted northern walk,
  // not either carriageway. Legal alternate routes can move around it.
  const centre = { x: 318.2163, z: 198.4197 }, size = 1.2;
  const zone = { kind: "area", role: "context", id: "Keep-the-reed-bed-open",
    context: { parkPaths: 0 }, priority: 1, points: [
      {x: centre.x - size, z: centre.z - size}, {x: centre.x + size, z: centre.z - size},
      {x: centre.x + size, z: centre.z + size}, {x: centre.x - size, z: centre.z + size},
    ] } as const;
  const rows = await build({...scene,features:[...scene.features,zone]});
  const inside = (p: XZ) => Math.abs(p.x - centre.x) < size && Math.abs(p.z - centre.z) < size;
  for (const i of rows.filter(isWalk))
    for (const m of i.meshes)
      for (let j = 0; j < m.positions.length; j += 3) {
        expect(inside(point(i.at,i.yaw,Number(m.positions[j]),Number(m.positions[j+2])))).toBe(false);
      }
}, 16_000);
