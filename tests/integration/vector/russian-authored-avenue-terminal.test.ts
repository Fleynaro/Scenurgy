import { expect, it } from "vitest";
import {
  openVectorGeneration, owner, pageBounds, type Context, type Lod, type Page, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { streets, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { createFeature } from "../../../apps/client/generation/vectors";
// eslint-disable-next-line no-restricted-imports -- Mirror the actual signed generation worker inputs.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";

const pt = (x: number, z: number) => ({ x, z });
const ring = (a: number, b: number, c: number, d: number) => [pt(a,b), pt(c,b), pt(c,d), pt(a,d)];
const cases = [[909,19,12,1.875],[176,-22,18,5.0625],[101,113,24,8.125]] as const;

/** @param seed - Held-out authored city seed. @param x - Signed T station on the avenue.
 * @param width - Full road allocation, including kerbs. @param region - Local rules.
 * @param stop - Feeder endpoint; zero really touches the original chord. */
function drawing(seed: number, x: number, width: number, region: Context["region"] = "russia", stop = 0) {
  const features: VectorMap["features"][number][] = [];
  const map: VectorMap = {
    version: 1, mode: "exterior", seed, features,
    context: { region, era: "modern", density: 0.67, urbanDetail: 0.72, cost: 0.42, urbanRelief: 0, urbanSpread: 0 },
  };
  const area = (id: string, role: "city" | "district", points: readonly XZ[], context?: Context) => {
    const feature = createFeature(map, "area", role, points, 0);
    if (feature?.kind !== "area") throw Error("Missing editor area tool");
    features.push({ ...feature, id, ...(context && { context }) });
  };
  area("Regional-city", "city", ring(-441,-355,442,353));
  area("Market-quarter", "district", ring(-420,-170,406,-0.6), {
    density: 0.73, centrality: 0.52, cost: 0.53, landUse: "mixed",
  });
  area("Garden-quarter", "district", ring(-422,0.6,406,282), {
    density: 0.47, centrality: 0.14, cost: 0.37, landUse: "residential",
  });
  const line = (id: string, w: number, a: XZ, b: XZ) => {
    const feature = createFeature(map, "line", "road", [a, b], 0);
    if (feature?.kind !== "line") throw Error("Missing editor road tool");
    features.push({ ...feature, id, width: w });
  };
  line("Main-avenue", width, pt(-488,0), pt(490,0));
  line("West-crossing", 10.6, pt(-191,-390), pt(-191,400));
  line("Market-feeder", 8.8, pt(x-41,-389), pt(x,stop));
  return map;
}

/** @param source - Reloadable map. @param page - Observer, not necessarily the junction owner. */
function plan(source: VectorMap, page: Page) {
  const { prepared, issues } = prepareMap(source);
  if (!prepared) throw Error(JSON.stringify(issues));
  const terrain = (bounds: ReturnType<typeof pageBounds>) => {
    const map = prepared.featuresFor(bounds), surface = surfaceFor(map);
    return { bounds, map, surface, reservations: caveReservations(map, surface) };
  };
  const { surface, ...input } = terrain(pageBounds(page));
  return streets({ ...input, contextAt: prepared.contextAt, transitAt: terrain,
    surveyAt: p => terrain(pageBounds(owner(p))) }, surface);
}
const world = (r: RoadPiece, v: XZ) => ({
  x: r.at.x + v.x*Math.cos(r.yaw) + v.z*Math.sin(r.yaw),
  z: r.at.z - v.x*Math.sin(r.yaw) + v.z*Math.cos(r.yaw),
});
const hub = (p: ReturnType<typeof plan>, x: number, z = 0) => p.pieces.find(r =>
  r.classId === "junction" && Math.hypot(r.at.x-x,r.at.z-z) < 1e-6);
const extensions = (p: ReturnType<typeof plan>) => p.pieces.filter(r =>
  r.source === "Market-feeder" && r.id.includes("approach"));

/** @param drawing - Uncropped Editor source. @param x - Original junction station.
 * @param pieces - Native surveys on opposite sides of its signed edge.
 * @param lod - Compiled geometry tier. @returns Only actual verified native road contacts. */
async function ground(drawing: VectorMap, x: number, pieces: readonly RoadPiece[], lod: Lod) {
  const left = Math.floor((x-95)/8)*8;
  const keys = new Map<string, Page>();
  for (const r of pieces) {
    const nodes = r.route.nodes.map(n => world(r,n)), reach = Math.max(...r.route.links.map(l => l.width),0);
    if (Math.max(...nodes.map(n => n.x))+reach < x-82 || Math.min(...nodes.map(n => n.x))-reach > x+82)
      continue;
    if (!nodes.some(n => n.z >= -145-reach && n.z < 145+reach)) continue;
    const p = owner(r.at);
    if (p.z === 0 || p.z === -1) keys.set(JSON.stringify(p),p);
  }
  const session = openVectorGeneration(drawing);
  const grid = new SurfaceGrid({ min: pt(left,-88), max: pt(left+192,104) });
  const seen = new Set<string>();
  for (const page of keys.values()) {
    const result = await session.page({page,lod});
    expect(result.issues).toEqual([]);
    for (const item of result.instances) {
      if (!["junction","road","bridge","interchange"].includes(item.classId)) continue;
      expect(seen.has(item.id)).toBe(false);
      expect(owner(item.at)).toEqual(page);
      seen.add(item.id);
      for (const mesh of item.meshes) Array.from(grid.add(item,mesh));
    }
  }
  return { grid, seen };
}

it.each(cases)("retains the authored T and stepwise native wheel paths, seed %i", async (seed,x,width,outer) => {
  const map = drawing(seed,x,width), source = owner(pt(x,0)), opposite = owner(pt(x,-0.1));
  const first = plan(map,source), second = plan(map,opposite);
  const join = hub(first,x);
  if (!join) throw Error("Missing the unchanged original T position");
  expect(hub(second,x)).toEqual(join);
  expect(hub(plan({ ...map, features: [...map.features].reverse() },source),x)).toEqual(join);
  expect(first.issues).toEqual([]);
  expect(second.issues).toEqual([]);
  expect(join.route.links.map(l => l.width).sort((a,b) => a-b)).toEqual([8.8,width,width]);
  expect(extensions(first)).toEqual([]);
  const feed = join.route.links.find(l => l.width === 8.8);
  const mouth = feed && join.route.nodes[feed.to];
  if (!mouth) throw Error("Missing the feeder's real receiving mouth");
  expect(world(join,mouth).z).toBeLessThan(0);
  const all = [...new Map([...first.pieces,...second.pieces].map(p => [p.id,p])).values()];
  for (const r of all.filter(p => p.source === "Main-avenue" && p.classId === "road"))
    for (const node of r.route.nodes) expect(world(r,node).z).toBeCloseTo(0,6);
  for (const node of all.filter(p => p.source === "Market-feeder" && p.classId === "road").flatMap(p =>
      p.route.nodes.map(n => world(p,n)))) {
    expect(node.z).toBeLessThan(0);
    expect(node.x - x - node.z*41/389).toBeCloseTo(0,6);
  }
  for (const lod of (width === 18 ? [1,2] : [1]) as Lod[]) {
    const { grid, seen } = await ground(map,x,all,lod);
    expect(seen.has(join.id)).toBe(true);
    let checked = 0;
    const wheel = (px: number, pz: number) => {
      const touch = grid.sample(px,pz);
      if (touch?.kind !== "road" || Math.abs(touch.y-5.08) > 0.004)
        throw Error(JSON.stringify({ seed,width,lod,px,pz,touch }));
      checked++;
    };
    // Both wheels in both outer driving lanes; advance in half-metre steps
    // across the actual junction, both sockets and a signed page seam.
    for (let dx = -82; dx <= 82; dx += 0.5) for (const sign of [-1,1])
      for (const tyre of [-0.74,0.74]) wheel(x+dx,sign*outer+tyre);
    const theta = Math.atan2(41,389);
    for (let s = -78; s <= -6; s += 0.5) for (const tyre of [-0.74,0.74])
      wheel(x+s*Math.sin(theta)+tyre*Math.cos(theta),s*Math.cos(theta)-tyre*Math.sin(theta));
    // Follow two smooth quarter turns from the approach into the existing
    // avenue. The tyre offsets follow each tangent, not a point on paint.
    for (const side of [-1,1]) for (let i=0;i<=24;i++) {
      const u=i/24, v=1-u, radius=6;
      const ax=-radius*Math.sin(theta), az=-radius*Math.cos(theta), bx=side*radius;
      const dx=-2*v*ax+2*u*bx, dz=-2*v*az, run=Math.hypot(dx,dz);
      for (const tyre of [-0.74,0.74]) wheel(x+v*v*ax+u*u*bx+tyre*dz/run,v*v*az-tyre*dx/run);
    }
    console.info("Authored road wheel continuity", {seed,width,lod,checked});
  }
}, 75_000);

it("does not consume free ends, change the American convention or hide impossible authored spacing", () => {
  const stop = -35, x = 113, where = owner(pt(x,0));
  const free = plan(drawing(101,x,24,"russia",stop),where);
  expect(free.issues).toEqual([]);
  expect(extensions(free).length).toBeGreaterThan(0);
  expect(hub(free,x,stop)?.route.links).toHaveLength(2);
  const american = plan(drawing(101,x,24,"american"),where);
  expect(american.issues).toEqual([]);
  expect(hub(american,x)?.route.links).toHaveLength(4);
  expect(extensions(american).some(p => p.at.z > 20)).toBe(true);
  const nativeCrossing = hub(plan(drawing(101,x,24),owner(pt(-191,0))),-191);
  expect(nativeCrossing?.route.links.map(l => l.width).sort((a,b) => a-b)).toEqual([10.6,10.6,24,24]);
  const a = drawing(101,x,24);
  const dense: VectorMap = { ...a, features: [...a.features, {
    id: "Second-authored-feeder", kind: "line", role: "road", width: 8.8,
    points: [pt(x+9,0),pt(x+12,401)],
  }] };
  expect(plan(dense,where).issues.some(i => i.code === "unsupported" && i.source === "Main-avenue"))
    .toBe(true);
});
