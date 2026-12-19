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

/** @param compact - A shallower and narrower authored field on an oblique road.
 * @returns Two genuine editing scenarios with the same prior park permission. */
function oneFrontage(compact = false): VectorMap {
  const skew = compact ? .32 : 0;
  const place = (x:number,z:number) => point({x:80,z:80},skew,x-80,z-80);
  const corners = compact ? [[55,76],[84,76],[86,85],[60,88]] as const
    : [[57,76],[104,76],[107,102],[60,108]] as const;
  return {
    version:1,mode:"exterior",seed:compact?721:261,
    context:{region:"russia",era:"modern",density:0,walkLeftDemand:1,walkRightDemand:1},
    features:[
      {id:"town",kind:"area",role:"settlement",points:[{x:0,z:0},{x:250,z:0},{x:250,z:220},{x:0,z:220}]},
      {id:"one-frontage",kind:"area",role:"field",context:{parkPaths:.76,cultivation:0},
        points:corners.map(([x,z])=>place(x,z))},
      {id:"garden-street",kind:"line",role:"road",width:10,points:[place(20,70),place(125,70)]},
    ],
  };
}
const returnWalk = (i:Instance) => i.source==="one-frontage" && i.params?.layout===parkLayout;

it("builds distinct curved walks returning to two real sockets on the only frontage",async()=>{
  const results: number[]=[];
  for(const compact of [false,true]) {
    const map=oneFrontage(compact), session=openVectorGeneration(map), where={x:0,z:0};
    const noPaths=openVectorGeneration({ ...map,features:map.features.map(f=>f.id==="one-frontage"
      ? {...f,context:{...f.context,parkPaths:0}} : f) });
    let stable:string|undefined;
    for(const lod of [2,1,0] as const) {
      const current=await session.page({page:where,lod}), old=await noPaths.page({page:where,lod});
      expect(current.issues).toEqual([]);
      expect(old.issues).toEqual([]);
      expect(old.instances.some(returnWalk)).toBe(false);
      const paths=current.instances.filter(returnWalk);
      expect(paths).toHaveLength(1);
      const path=paths[0];
      if(!path?.params)throw Error("Expected one native return promenade");
      const [host,other]=hostsOf(path,current.instances);
      expect(host.id).toBe(other.id);
      expect(host.source).toBe("garden-street");
      const baseline=old.instances.find(i=>i.id===host.id);
      if(!baseline)throw Error("Missing byte control for the existing road");
      expect(host.meshes).toEqual(baseline.meshes);
      expect(host.at).toEqual(baseline.at);
      const q=path.params;
      const signature=JSON.stringify([path.at,path.params]);
      if(stable)expect(signature).toBe(stable);
      stable=signature;
      const curve:AccessCurve=[{x:Number(q.ax),z:Number(q.az)},{x:Number(q.bx),z:Number(q.bz)},
        {x:Number(q.cx),z:Number(q.cz)},{x:Number(q.dx),z:Number(q.dz)}];
      const side=q.side,station=q.parkStation;
      if((side!==0&&side!==1&&side!==-1)||typeof station!=="number")throw Error("Missing native path controls");
      const rows=parkCourses(curve,side,station);
      const grid=new SurfaceGrid({min:{x:0,z:0},max:{x:128,z:128}});
      for(const i of [path,host])for(const mesh of i.meshes)Array.from(grid.add(i,mesh));
      const first=rows[0],last=rows.at(-1),middle=rows[6];
      if(!first||!last||!middle)throw Error("Missing walk ends and centre");
      const chord=Math.hypot(last.x-first.x,last.z-first.z);
      let samples=0;
      for(let j=1;j<rows.length;j++){
        const a=rows[j-1]!,b=rows[j]!;
        for(let i=0;i<8;i++)for(const d of [-.68,0,.68]) {
          const t=(i+.5)/8,x=(1-t)*(a.x+d*a.side.x)+t*(b.x+d*b.side.x),
            z=(1-t)*(a.z+d*a.side.z)+t*(b.z+d*b.side.z);
          const hit=grid.sample(path.at.x+x,path.at.z+z);
          if(hit?.kind!=="walk"||Math.abs(hit.y-(5+a.y*(1-t)+b.y*t))>.017)
            throw Error("Broken park course "+JSON.stringify({compact,lod,j,i,d,hit}));
          ++samples;
        }
      }
      for(const [a,b] of [[first,rows[1]!],[last,rows[11]!]] as const) {
        const run=Math.hypot(a.x-b.x,a.z-b.z);
        for(const t of [.03,.16,.41])expect(grid.sample(
          path.at.x+a.x+t*(a.x-b.x)/run,path.at.z+a.z+t*(a.z-b.z)/run)?.kind).toBe("walk");
      }
      // Only a curved strip, not a fully paved field, separates the
      // central lawn from the two already-connected sidewalk sockets.
      const centre={x:(first.x+last.x)/2,z:(first.z+last.z)/2};
      expect(grid.sample(path.at.x+.52*centre.x+.48*middle.x,path.at.z+.52*centre.z+.48*middle.z)).toBeUndefined();
      const depth=Math.hypot(middle.x-centre.x,middle.z-centre.z);
      expect(depth).toBeGreaterThan(3.0);
      if(lod===2)results.push(chord);
      console.log("ONE-FRONTAGE",JSON.stringify({compact,lod,chord,depth,samples,at:path.at}));
    }
  }
  expect(results[0]!-results[1]!).toBeGreaterThan(2.5);
},20000);

it("does not bypass missing local sidewalk, unwalkable second frontage or an authored zero",async()=>{
  const map=oneFrontage(), field=map.features.find(f=>f.id==="one-frontage");
  if(field?.kind!=="area")throw Error("Missing park boundary");
  const second={ id:"other-unwalkable-frontage",kind:"line",role:"road",width:5,
    points:[{x:23,z:111},{x:126,z:111}] } as const;
  for(const drawing of [
    {...map,features:map.features.map(f=>f.id==="garden-street" && f.kind==="line" ? {...f,width:5} : f)},
    {...map,features:[...map.features,second]},
    {...map,features:[...map.features,{...field,role:"context" as const,id:"no-park",priority:4,
        context:{parkPaths:0}}]},
  ]){
    const generated=await openVectorGeneration(drawing).page({page:{x:0,z:0},lod:1});
    expect(generated.issues).toEqual([]);
    expect(generated.instances.some(i=>i.source==="garden-street")).toBe(true);
    expect(generated.instances.some(returnWalk),drawing.features.map(f=>f.id).join(", ")).toBe(false);
  }
},16000);

it("retains one signed route owner across a chunk even when its neighbour generates first",async()=>{
  const base=oneFrontage(true), shifted:VectorMap={...base,
    features:base.features.map(f=>f.id!=="town" && f.kind!=="point"
      ? {...f,points:f.points.map(v=>({x:v.x+58,z:v.z}))} : f)};
  const west={x:0,z:0},east={x:1,z:0};
  const first=openVectorGeneration(shifted), reversed=openVectorGeneration(shifted);
  const ahead=await first.page({page:east,lod:2});
  const ownerPage=await first.page({page:west,lod:2});
  const ordinary=await reversed.page({page:west,lod:2});
  const after=await reversed.page({page:east,lod:2});
  for(const p of [ahead,ownerPage,ordinary,after]) expect(p.issues).toEqual([]);
  const route=ownerPage.instances.find(returnWalk);
  if(!route)throw Error("Missing park route at the signed west seam");
  expect(owner(route.at)).toEqual(west);
  expect(route.meshes.some(m=>m.positions.some((n,i)=>i%3===0 && n+route.at.x>128))).toBe(true);
  expect(ahead.dependencies).toContainEqual(west);
  expect(after.dependencies).toContainEqual(west);
  expect(ahead.instances.some(returnWalk)).toBe(false);
  expect(after.instances.some(returnWalk)).toBe(false);
  expect(ownerPage.instances.filter(returnWalk)).toEqual(ordinary.instances.filter(returnWalk));
},12000);
