import { expect, it } from "vitest";
import {
  openVectorGeneration, owner, pageBounds, type Context, type Line, type Lod, type Page,
  type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { streets, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { createFeature } from "../../../apps/client/generation/vectors";
// eslint-disable-next-line no-restricted-imports -- Reproduce the worker's exact signed survey.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
// eslint-disable-next-line no-restricted-imports -- Survey the same source centre lines as native Streets.
import { cut, distance, heading, interpolate, offset } from "../../../asset-packs/generation/urban/metric";

const pt = (x: number, z: number) => ({ x, z });
const polygon = (x: number, z: number, right: number, far: number) =>
  [pt(x,z), pt(right,z+11), pt(right-9,far), pt(x,far-12)];

/** @param seed - Exact admitted district seed.
 * @param level - Signed common arterial position.
 * @param gap - Nominal difference in parallel street origins, metres.
 * @param width - Real full boulevard allocation, metres.
 * @returns Editable roads and two occupied district styles, not provider recipes. */
function drawing(seed: number, level: number, gap: number, width: number) {
  const features: VectorMap["features"][number][] = [];
  const map: VectorMap = {
    version: 1, mode: "exterior", seed, features,
    context: { region: "russia", era: "modern", density: 0.7,
      urbanDetail: 0.61, cost: 0.42, urbanSpread: 0, urbanRelief: 0 },
  };
  const area = (id: string, role: "city" | "district", points: readonly XZ[], context?: Context) => {
    const feature = createFeature(map, "area", role, points, 0);
    if (feature?.kind !== "area") throw Error("Missing editor area instrument");
    features.push({ ...feature, id, ...(context && { context }) });
  };
  area("city", "city", polygon(-509, -511, 507, 494));
  area("housing", "district", polygon(-450,1,451,413), {
    density: 0.81, landUse: "residential", cost: 0.37,
  });
  area("central", "district", polygon(-451,-416,452,-22), {
    density: 0.79, landUse: "mixed", cost: 0.53,
  });
  const line = (id: string, width: number, a: XZ, b: XZ): Line => {
    const feature = createFeature(map, "line", "road", [a,b], 0);
    if (feature?.kind !== "line") throw Error("Missing editor road instrument");
    const road = { ...feature, id, width };
    features.push(road);
    return road;
  };
  const main = line("avenue", width, pt(-608,level), pt(615,level+31));
  line("collectorA", 10.6, pt(-230,-619), pt(-175,616));
  line("collectorB", 12, pt(183,-613), pt(243,641));
  const local = line("side-avenue", 10.6, pt(-550,level+gap), pt(567,level+gap+25));
  return { map, main, local };
}

/** @param map - Complete source document. @returns The production signed
 * planner, including ground/caves and neighbour survey on the same revision. */
function survey(map: VectorMap) {
  const { prepared, issues } = prepareMap(map);
  if (!prepared) throw Error(JSON.stringify(issues));
  const terrain = (bounds: ReturnType<typeof pageBounds>) => {
    const input = prepared.featuresFor(bounds), surface = surfaceFor(input);
    return { bounds, map: input, surface, reservations: caveReservations(input, surface) };
  };
  return (page: Page) => {
    const { surface, ...input } = terrain(pageBounds(page));
    const result = streets({ ...input, contextAt: prepared.contextAt,
      transitAt: terrain, surveyAt: p => terrain(pageBounds(owner(p))),
      ...(prepared.protectedLand && { protectedLand: prepared.protectedLand }),
      ...(prepared.landUseCovers && { landUseCovers: prepared.landUseCovers }) }, surface);
    expect(result.issues).toEqual([]);
    return result.pieces;
  };
}
const world = (r: RoadPiece, n: XZ) => offset(r.at, r.yaw, n.x, n.z);
const endpoints = (r: RoadPiece) => r.route.nodes.map(n => world(r,n));
const feed = (r: RoadPiece) => r.classId === "road" && r.id.includes(String.raw`\"feed\"`);
const terminates = (r: RoadPiece, p: XZ) => endpoints(r).some(q => distance(p,q) < 1e-6);

/** @param map - Editor document. @param pieces - Plans including off-page owners.
 * @param center - Checked junction in metres. @param lod - Actual native tier.
 * @returns Real AutoSim tyre/walk surface populated from owned render meshes. */
async function native(map: VectorMap, pieces: readonly RoadPiece[], center: XZ, lod: Lod) {
  const min = pt(Math.floor((center.x-92)/8)*8, Math.floor((center.z-92)/8)*8);
  const max = pt(min.x+192,min.z+192), grid = new SurfaceGrid({ min,max });
  const pages = new Map<string, Page>(), keys = new Map<string, string>();
  for (const r of pieces) {
    const points = endpoints(r), pad = Math.max(...r.route.links.map(l => l.width),0);
    if (Math.max(...points.map(p => p.x))+pad < min.x || Math.min(...points.map(p => p.x))-pad >= max.x ||
        Math.max(...points.map(p => p.z))+pad < min.z || Math.min(...points.map(p => p.z))-pad >= max.z) continue;
    const p = owner(r.at), key = [p.x,p.z].join(":");
    pages.set(key,p);
    keys.set(r.id,key);
  }
  const session = openVectorGeneration(map), seen = new Set<string>();
  for (const [key,page] of [...pages.entries()].reverse()) {
    const result = await session.page({page,lod,crop:{min,max}});
    expect(result.issues).toEqual([]);
    for (const p of result.instances) {
      if (!keys.has(p.id)) continue;
      expect(keys.get(p.id)).toBe(key);
      expect(seen.has(p.id)).toBe(false);
      seen.add(p.id);
      for (const mesh of p.meshes) Array.from(grid.add(p,mesh));
    }
  }
  return { grid, seen };
}
type Probe = (p: XZ) => void;

/** @param road - Author's unchanged signed chord. @param point - Test window centre.
 * @param lanes - Offset in the two opposing outer lanes, metres.
 * @param wheel - Native tyre height probe. */
function through(road: Line, point: XZ, lanes: number, wheel: Probe) {
  const [a,b] = road.points;
  if (!a || !b) throw Error("Missing directed arterial");
  const yaw = heading(a,b);
  const station = (point.x-a.x)*Math.sin(yaw) + (point.z-a.z)*Math.cos(yaw);
  for (let d=-40; d<=40; d+=0.5) for (const side of [-1,1]) for (const tyre of [-0.74,0.74])
    wheel(offset(a,yaw,side*lanes+tyre,station+d));
}

/** @param center - Unmoved signed hub station. @param from - Feeder bearing.
 * @param to - Desired new street bearing. @param wheel - Real tyre surface probe. */
function turn(center: XZ, from: number, to: number, wheel: Probe) {
  const a = offset(center,from,0,13), b = offset(center,to,0,13);
  for (let i=0; i<=48; i++) {
    const t=i/48, u=1-t;
    const tangent = Math.atan2(u*(center.x-a.x)+t*(b.x-center.x),
      u*(center.z-a.z)+t*(b.z-center.z));
    const position = pt(u*u*a.x+2*t*u*center.x+t*t*b.x, u*u*a.z+2*t*u*center.z+t*t*b.z);
    for (const tyre of [-0.74,0.74]) wheel(offset(position,tangent,tyre,0));
  }
}

const cases = [
  {seed:138, level:0, gap:51, witness:pt(-40,62), lod:1, width:18, outerLane:5.0625},
  {seed:405, level:53, gap:47, witness:pt(134,113), lod:0, width:18, outerLane:5.0625},
  {seed:176, level:-65, gap:51, witness:pt(-88,-4), lod:1, width:18, outerLane:5.0625},
  {seed:138, level:0, gap:51, witness:pt(-40,62), lod:2, width:14, outerLane:3.1667},
  {seed:405, level:53, gap:47, witness:pt(134,113), lod:1, width:16, outerLane:4.3125},
] satisfies {seed:number;level:number;gap:number;witness:XZ;lod:Lod;width:number;outerLane:number}[];

it.each(cases)("lands an unchanged local chord on the first fitting street (seed $seed, $width m)", async ({seed,level,gap,witness,lod,width,outerLane}) => {
  const {map,main,local} = drawing(seed,level,gap,width);
  const q = survey(map), edited = survey({ ...map, features: [...map.features].reverse() });
  const at = owner(witness);
  const pieces = q(at);
  const [one,two] = local.points;
  if (!one||!two) throw Error("Missing drawn secondary street");
  const bearing = heading(one,two);
  const candidate = pieces.find(r => r.classId === "junction" && distance(r.at,witness)<3 &&
    r.route.links.length===3 && r.route.links.filter(l => l.width===local.width).length>=2);
  if (!candidate) throw Error("No genuine nearer T at " + JSON.stringify(witness));
  const [a,b] = main.points;
  if (!a||!b) throw Error("Missing drawn through road");
  const match = candidate.route.nodes.slice(1).map(n => world(candidate,n))
    .flatMap(p=>pieces.filter(r=>feed(r)&&terminates(r,p)).map(r=>({ p,r })));
  expect(match).toHaveLength(1);
  const route = match[0];
  if (!route) throw Error("Missing physically matched branch");
  const far = endpoints(route.r).find(q=>distance(q,route.p)>1e-6);
  if (!far) throw Error("Missing original neighbourhood side");
  // Actual primary/secondary axes are preserved. No new junction lives
  // at the old visual overlap between the two independent authored roads.
  for (const p of pieces) {
    if (p.classId!=="road" || p.source!==local.id && p.source!==main.id) continue;
    const [u,v] = p.source===local.id ? [one,two] : [a,b];
    const lens = heading(u,v);
    for(const n of endpoints(p))
      expect((n.x-u.x)*Math.cos(lens)-(n.z-u.z)*Math.sin(lens)).toBeCloseTo(0,5);
  }
  const neighbour = owner(far);
  const pages = [...pieces,...q(neighbour),...q({x:at.x,z:at.z-1})];
  const unique = [...new Map(pages.map(r=>[r.id,r])).values()];
  // Every true feeder connects through a retained native socket, never
  // through the middle of a second signed carriageway as a second draw.
  for (const feeder of unique.filter(feed)) for (const road of [main, local]) {
    const [u,v] = endpoints(feeder), [one,two] = road.points;
    if (!u || !v || !one || !two) throw Error("Missing feeder or receiving road ends");
    const hit = cut(u,v,one,two);
    expect(!!(hit && hit.t>1e-5 && hit.t<1-1e-5)).toBe(false);
  }
  for (const physical of [candidate,route.r]) for(const plan of [q(neighbour),edited(at)])
    expect(plan.find(p=>p.id===physical.id)).toEqual(physical);
  const { grid,seen } = await native(map,unique,candidate.at,lod);
  expect(seen.has(candidate.id)).toBe(true);
  expect(seen.has(route.r.id)).toBe(true);
  let count=0;
  const wheel = (p: XZ) => {
    const touch=grid.sample(p.x,p.z);
    if(touch?.kind!=="road" || Math.abs(touch.y-5.08)>0.004)
      throw Error(JSON.stringify({seed,p,touch}));
    count++;
  };
  const localYaw=heading(candidate.at,far);
  for (let s=3; s<=distance(candidate.at,far)-1; s+=0.5)
    for (const tyre of [-0.74,0.74]) wheel(offset(candidate.at,localYaw,tyre,s));
  for (const direction of [bearing,bearing+Math.PI]) turn(candidate.at,localYaw,direction,wheel);
  through(main,candidate.at,outerLane,wheel);
  through(local,candidate.at,1.525,wheel);
  console.info("Native receiving roads, sound through wheels and turns", { seed, lod, count, owners:[at,owner(route.r.at)] });
}, 90000);

it.each([{width:24, outerLane:8.125}, {width:14, outerLane:3.1667}])(
"keeps both walk edges if a secondary lane cannot land on the nearer road ($width m)", async ({width,outerLane}) => {
  const {map,main,local} = drawing(176,0,62,width);
  const ghost=pt(-231.643477,69.125258), at=owner(ghost), q=survey(map);
  const pieces=q(at), [a,b]=local.points;
  if (!a || !b) throw Error("Missing the drawn receiving corridor");
  const yaw=heading(a,b);
  const arms = pieces.filter(feed);
  expect(arms.length).toBeGreaterThan(0);
  for(const p of arms) {
    const [u,v]=endpoints(p);
    if (!u||!v) throw Error("Missing ordinary feeder endpoints");
    const hit=cut(u,v,a,b);
    // The old baseline opened no hub here. Tiny boundary-only numerical
    // touches are not counted as physical through-road overlap.
    expect(!!(hit && hit.t>1e-5 && hit.t<1-1e-5)).toBe(false);
  }
  const {grid}=await native(map,pieces,ghost,1);
  const level=(p:XZ,kind:"road"|"walk",y:number)=>{
    const hit=grid.sample(p.x,p.z);
    if(hit?.kind!==kind || Math.abs(hit.y-y)>0.004) throw Error(JSON.stringify({p,kind,hit}));
  };
  through(main,ghost,outerLane,p=>{ level(p,"road",5.08); });
  through(local,ghost,1.525,p=>{ level(p,"road",5.08); });
  for(let s=-6;s<=6;s+=0.5) for(const side of [-1,1])
    level(offset(ghost,yaw,side*4.4,s),"walk",5.23);
  // An ordinary *authored* at-grade cross street still actually admits a
  // wheel path onto this same arterial, independent of automatic sockets.
  const source=map.features.find(f=>f.id==="collectorA");
  if(source?.kind!=="line") throw Error("Missing authored cross street");
  const [m,n]=main.points,[u,v]=source.points;
  if (!m || !n || !u || !v) throw Error("Missing authored approach endpoints");
  const contact=cut(m,n,u,v);
  if (!contact) throw Error("Missing authored intersection");
  const node=interpolate(m,n,contact.t);
  for(const side of [0,Math.PI])
    turn(node,heading(u,v)+Math.PI,heading(m,n)+side,p=>{ level(p,"road",5.08); });
}, 90000);
