import { expect, it } from "vitest";
import {
  openVectorGeneration, owner, pageBounds, type Context, type Line, type Lod, type Page,
  type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { projectStreet, streets, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { createFeature } from "../../../apps/client/generation/vectors";
// eslint-disable-next-line no-restricted-imports -- Reproduce the worker's signed road survey.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
// eslint-disable-next-line no-restricted-imports -- Compare authored lines with native world transforms.
import { distance, heading, offset } from "../../../asset-packs/generation/urban/metric";

type Witness = {
  seed: number; at: XZ; main: number; branch: number; yaw: number; acute: number; fork: boolean;
};
const pt = (x: number,z: number) => ({x,z});
const ring = (a: number,b: number,c: number,d: number) => [pt(a,b),pt(c,b),pt(c,d),pt(a,d)];
const modern: Context = {region:"russia",era:"modern",density:0.56,centrality:0.41,cost:0.42,
  urbanRelief:0,urbanDetail:0.5,urbanSpread:0};
const examples = [
  {seed:278,at:pt(123,-9),main:24,branch:18,yaw:0.42,acute:12,fork:false,lod:0,lanes:[4,4,6,6]},
  {seed:541,at:pt(-130,124),main:18,branch:10.6,yaw:1.91,acute:9.5,fork:true,lod:1,lanes:[2,4,4]},
] satisfies (Witness & { lod: Lod; lanes: number[] })[];

/** @param f - Real editor widths, seed, centre and bearing.
 * @param context - Alternate global style for an unchanged control.
 * @returns A drawn two-course assembly within an occupied district. */
function drawing(f: Witness, context=modern) {
  const features: VectorMap["features"][number][] = [];
  const map: VectorMap = { seed:f.seed,mode:"exterior",version:1,context,features };
  const area=(id: string,role:"city"|"district",points:readonly XZ[],context?:Context)=>{
    const feature=createFeature(map,"area",role,points,0);
    if(feature?.kind!=="area")throw Error("Missing editor area instrument");
    features.push({...feature,id,...(context&&{context})});
  };
  area("City","city",ring(-523,-532,541,515));
  area("Housing","district",ring(-510,4,490,470),{density:0.66,landUse:"residential"});
  const road=(id: string,width: number,yaw: number,fork: boolean):Line=>{
    const a=fork?f.at:offset(f.at,yaw,0,-410),b=offset(f.at,yaw,0,410);
    // The Editor admits a millimetre chord. Compare the public geometry
    // to that exact source, not a pre-quantisation trigonometric ray.
    const points=[a,b].map(p=>pt(Math.round(p.x*1000)/1000,Math.round(p.z*1000)/1000));
    const feature=createFeature(map,"line","road",points,0);
    if(feature?.kind!=="line")throw Error("Missing editor road instrument");
    const result={...feature,id,width};
    features.push(result);
    return result;
  };
  const main=road("avenue",f.main,f.yaw,false);
  const local=road("neighbourhood",f.branch,f.yaw+f.acute*Math.PI/180,f.fork);
  return {map,main,local};
}

/** @param map - Editor document. @returns Independent local owner surveys. */
function solve(map: VectorMap) {
  const {prepared,issues}=prepareMap(map);
  if(!prepared)throw Error(JSON.stringify(issues));
  const terrain=(bounds:ReturnType<typeof pageBounds>)=>{
    const visible=prepared.featuresFor(bounds), surface=surfaceFor(visible);
    return {map:visible,bounds,surface,reservations:caveReservations(visible,surface),
      ...(prepared.protectedLand&&{protectedLand:prepared.protectedLand}),
      ...(prepared.landUseCovers&&{landUseCovers:prepared.landUseCovers})};
  };
  return (page:Page)=>{
    const {surface,...input}=terrain(pageBounds(page));
    return streets({...input,contextAt:prepared.contextAt,surveyAt:v=>terrain(pageBounds(owner(v))),
      transitAt:terrain},surface);
  };
}
const close = (items: readonly RoadPiece[], at: XZ) =>
  items.find(r=>r.classId==="junction"&&distance(r.at,at)<0.02);
const world = (r: RoadPiece,n:XZ) => offset(r.at,r.yaw,n.x,n.z);

/** @param map - Complete editor document. @param junction - Approved assembly.
 * @param pieces - Signed demand from adjacent observers. @param lod - Native tier.
 * @returns Actual tyre support from the two authored roads and their native hub. */
async function wheelGrid(map:VectorMap,junction:RoadPiece,pieces:readonly RoadPiece[],lod:Lod) {
  const min=pt(Math.floor((junction.at.x-130)/8)*8,Math.floor((junction.at.z-130)/8)*8);
  const max=pt(min.x+272,min.z+272), grid=new SurfaceGrid({min,max});
  const pages=new Map<string,Page>(), owners=new Map<string,string>();
  for (const piece of pieces) {
    if (piece.id!==junction.id &&
        (piece.classId!=="road" || piece.source!=="avenue" && piece.source!=="neighbourhood")) continue;
    const points=piece.route.nodes.map(n=>world(piece,n));
    if (points.every(p=>p.x<min.x-12) || points.every(p=>p.x>max.x+12) ||
        points.every(p=>p.z<min.z-12) || points.every(p=>p.z>max.z+12)) continue;
    if (distance(piece.at,junction.at)>209)continue;
    const at=owner(piece.at), key=[at.x,at.z].join(":");
    pages.set(key,at);
    owners.set(piece.id,key);
  }
  const session=openVectorGeneration(map), seen=new Set<string>();
  for(const [key,page] of [...pages.entries()].reverse()){
    const out=await session.page({page,lod});
    expect(out.issues).toEqual([]);
    for(const i of out.instances) {
      if(!owners.has(i.id))continue;
      expect(owners.get(i.id)).toBe(key);
      expect(seen.has(i.id)).toBe(false);
      seen.add(i.id);
      for(const m of i.meshes)Array.from(grid.add(i,m));
    }
  }
  expect(pages.size).toBeGreaterThan(1);
  expect(seen.has(junction.id)).toBe(true);
  return grid;
}

it.each(examples)("retains authored centres and native wheel transfer on a shallow arterial in seed $seed", async f=>{
  const {map,main,local}=drawing(f);
  const q=solve(map), page=owner(f.at), plan=q(page);
  expect(plan.issues).toEqual([]);
  const hub=close(plan.pieces,f.at), origin=hub?.route.nodes[0];
  const [a,b]=main.points,[c,d]=local.points;
  if(!hub||origin?.setback===undefined||!a||!b||!c||!d)throw Error("Missing measured acute crossing");
  const bearing=heading(a,b), localYaw=heading(c,d);
  const reach=distance(origin,hub.route.nodes[1]??origin);
  const previous=f.main/2/Math.tan(f.acute*Math.PI/360)+4.1;
  expect(previous).toBeGreaterThan(110);
  expect(reach).toBeLessThan(110);
  expect(reach-origin.setback).toBeCloseTo(2.85,7);
  expect(projectStreet(hub.route,modern,f.lod).ports.filter(p=>p.surface==="road")
    .map(p=>p.profile?.lanes??0).sort((a,b)=>a-b)).toEqual(f.lanes);
  const observations=[page,{x:page.x+1,z:page.z},{x:page.x,z:page.z+1},
    {x:page.x-1,z:page.z-1}];
  const all=observations.flatMap(p=>{
    const r=q(p);
    expect(r.issues).toEqual([]);
    expect(close(r.pieces,f.at)).toEqual(hub);
    return r.pieces;
  });
  const reversed=solve({...map,features:[...map.features].reverse()})(page);
  expect(close(reversed.pieces,f.at)).toEqual(hub);
  const pieces=[...new Map(all.map(r=>[r.id,r])).values()];
  for(const r of pieces) {
    if(r.classId!=="road" || r.source!==main.id&&r.source!==local.id || r.id.includes("approach"))continue;
    const p=r.source===main.id?a:c, yaw=r.source===main.id?bearing:localYaw;
    for(const n of r.route.nodes){
      const o=world(r,n);
      expect((o.x-p.x)*Math.cos(yaw)-(o.z-p.z)*Math.sin(yaw)).toBeCloseTo(0,5);
    }
  }
  const grid=await wheelGrid(map,hub,pieces,f.lod);
  let count=0;
  const wheel=(p:XZ)=>{
    const hit=grid.sample(p.x,p.z);
    if(hit?.kind!=="road"||Math.abs(hit.y-5.08)>0.004)throw Error(JSON.stringify({seed:f.seed,p,hit}));
    count++;
  };
  for (const [yaw, lane, start] of [
    [bearing, f.main===24 ? 8.125 : 5.0625, -reach-4],
    [localYaw, f.branch===18 ? 5.0625 : 1.6, f.fork ? 5 : -reach-4],
  ] as const) {
    for(let s=start;s<=reach+4;s+=0.75)for(const d of [-1,1])for(const w of [-0.74,0.74])
      wheel(offset(hub.at,yaw,d*lane+w,s));
  }
  // Move smoothly from the shallower branch onto the opposite arterial
  // arm; signed tyre offsets follow each tangent, not the centreline.
  const from=offset(hub.at,localYaw,0,58), to=offset(hub.at,bearing+Math.PI,0,58);
  for(let i=0;i<=72;i++){
    const t=i/72,u=1-t;
    const p={ x:u*u*from.x+2*t*u*hub.at.x+t*t*to.x, z:u*u*from.z+2*t*u*hub.at.z+t*t*to.z };
    const yaw=Math.atan2(u*(hub.at.x-from.x)+t*(to.x-hub.at.x),u*(hub.at.z-from.z)+t*(to.z-hub.at.z));
    for(const tyre of [-0.74,0.74])wheel(offset(p,yaw,tyre,0));
  }
  console.info("Native acute arterial", {seed:f.seed,lod:f.lod,reach,count,at:hub.at,owners:observations});
},90000);

it("does not bypass the clearance envelope or consume a separate neighbourhood street",()=>{
  for(const f of [
    {seed:278,at:pt(123,-9),main:24,branch:18,yaw:1.04,acute:12,fork:false},
    {seed:991,at:pt(122,7),main:24,branch:10.6,yaw:1.04,acute:6.5,fork:false},
  ]){
    const {map}=drawing(f), q=solve(map), plan=q(owner(f.at));
    expect(close(plan.pieces,f.at)).toBeUndefined();
    const refusal=plan.issues.find(i=>i.code==="unsupported"&&i.source==="avenue");
    expect(refusal?.message).toContain("Acute authored road approaches");
    // A very large refusal may leave no authored road inside the junction
    // centre's survey. The untouched distant approach must still remain.
    const approach=q(owner(offset(f.at,f.yaw,0,334)));
    expect(approach.pieces.some(p=>p.classId==="road"&&p.source==="avenue")).toBe(true);
    if (f.seed===278) expect(plan.pieces.some(p=>p.classId==="road"&&p.source==="City"&&
      distance(p.at,pt(150,79))<28)).toBe(true);
  }
  const normal={seed:811,at:pt(-126,-2),main:24,branch:10.6,yaw:1.37,acute:23,fork:false};
  for(const region of ["russia","american"] as const){
    const {map}=drawing(normal,{...modern,region});
    const plan=solve(map)(owner(normal.at)), hub=close(plan.pieces,normal.at);
    expect(plan.issues).toEqual([]);
    expect(hub?.route.links).toHaveLength(4);
    expect(hub?.route.nodes[0]?.setback).toBeUndefined();
  }
});
