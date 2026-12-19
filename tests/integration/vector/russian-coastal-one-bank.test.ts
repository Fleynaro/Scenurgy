
import { expect, it } from "vitest";
import { openVectorGeneration, owner, pageBounds, type Instance, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { approaches, caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { frontages, publicWay, sidewalkEdges, streets } from "@scenurgy/generation-pack/urban";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
import { standAt, stepWalk } from "../../../apps/client/games/city/walk";
// eslint-disable-next-line no-restricted-imports -- generator and worker use the same signed authored survey.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { cove } from "./shore-survey";

const cases=[
  {seed:927,side:-1,page:{x:-1,z:-3},road:{x:0,z:-3},hub:[18,1]},
  {seed:162,side:1,page:{x:-2,z:1},road:{x:-2,z:2},hub:[12,1]},
] as const;
type Approach=ReturnType<typeof approaches>["runs"][number];

function drawing(seed:number, side:-1|1):VectorMap {
  return {...cove,seed,context:{...cove.context,region:"russia",era:"modern",cost:.28,centrality:.41,
    density:.69,urbanDetail:.97,walkLeftDemand:Number(side<0),walkRightDemand:Number(side>0)}};
}
function env(map:VectorMap,page:{x:number,z:number}){
  const prepared=prepareMap(map).prepared;
  if(!prepared)throw Error("Missing canonical shore drawing");
  const terrain=(bounds:ReturnType<typeof pageBounds>)=>{
    const window=prepared.featuresFor(bounds), surface=surfaceFor(window);
    return {map:window,surface,bounds,reservations:caveReservations(window,surface),
      ...(prepared.protectedLand&&{protectedLand:prepared.protectedLand}),
      ...(prepared.landUseCovers&&{landUseCovers:prepared.landUseCovers}),
      ...(prepared.landUseOverlap&&{landUseOverlap:prepared.landUseOverlap})};
  };
  const {surface,...t}=terrain(pageBounds(page));
  const input={...t,page,lod:1 as const,contextAt:prepared.contextAt,
    surveyAt:(p:XZ)=>terrain(pageBounds(owner(p))),transitAt:terrain,
    resolve:()=>Promise.reject(Error("Planner only"))};
  const graph=streets(input,surface);
  const {layout,pavement}=publicWay(graph,input,surface);
  const lots=frontages(graph,layout,surface);
  const reservations=[...input.reservations,...pavement,...lots.map(l=>({id:l.id,bounds:l.bounds}))];
  const runs=approaches({...input,reservations},surface).runs;
  return {surface,input,graph,reservations,runs,pavement};
}
function seam(r:Approach){
  const k=r.kerb;
  if(!k)throw Error("No shoreline contact");
  const {frame:f,a}=r;
  const x=f.x+f.u*a.side+f.nx*a.depth,z=f.z+f.v*a.side+f.nz*a.depth;
  const step=-((x-k.point.x)*k.nx+(z-k.point.z)*k.nz)/(f.nx*k.nx+f.nz*k.nz);
  return {x:x+step*f.nx,z:z+step*f.nz};
}

it.each(cases)("lands only on the real facing one-sided Russian sidewalk: seed $seed", async f=>{
  const map=drawing(f.seed,f.side), planned=env(map,f.page);
  const name=JSON.stringify(["strand","Central",...f.hub]);
  const run=planned.runs.find(a=>a.frame.hub===name&&a.kerb);
  if(!run?.kerb)throw Error("The genuinely retained bank must receive its shore walk");
  const road=planned.graph.pieces.find(p=>p.id===run.kerb?.source);
  const link=road?.route.links[0];
  if(!road||!link?.walks)throw Error("No realised street");
  expect(owner(road.at)).toEqual(f.road);
  expect(link.walks).toEqual(f.side<0?[1.95,0]:[0,1.95]);
  const reservation=planned.pavement.find(p=>p.id===road.id);
  const signed=reservation && "sidewalk" in reservation ? reservation.sidewalk : undefined;
  if(!signed)throw Error("No signed public reservation");
  expect(signed.banks).toEqual(link.walks);

  // Reversing the axis and both signs preserves the same physical seam.
  const backwards={...road,route:{...road.route,links:[{
    ...link,from:link.to,to:link.from,walks:[link.walks[1],link.walks[0]] as const,
  }]}};
  const reverse=sidewalkEdges([backwards],planned.surface,p=>planned.input.contextAt(p.at)).get(road.id);
  if(!reverse)throw Error("Missing reversed reservation");
  expect(reverse.a).toEqual(signed.b);
  expect(reverse.b).toEqual(signed.a);
  const reversed=approaches({...planned.input,reservations:planned.reservations.map(r=>
    r.id===road.id?{...r,sidewalk:reverse}:r)},planned.surface).runs.find(r=>r.frame.hub===name&&r.kerb?.source===road.id);
  if(!reversed?.kerb)throw Error("Reversing the signed centreline moved its only walk");
  expect(seam(reversed).x).toBeCloseTo(seam(run).x,8);
  expect(seam(reversed).z).toBeCloseTo(seam(run).z,8);

  const other=env(drawing(f.seed,f.side===1?-1:1),f.page);
  const untouched=other.graph.pieces.find(p=>p.id===road.id);
  expect(untouched?.route.nodes).toEqual(road.route.nodes);
  expect(untouched?.route.links[0]?.width).toBe(link.width);
  expect(untouched?.route.links[0]?.walks).toEqual(backwards.route.links[0]?.walks);
  expect(other.runs.some(v=>v.frame.hub===name&&v.kerb?.source===road.id)).toBe(false);
  expect(sidewalkEdges([road],planned.surface,()=>({region:"american"})).size).toBe(0);
  expect(sidewalkEdges([road],planned.surface,()=>({region:"russia",era:"medieval"})).size).toBe(0);
  expect(sidewalkEdges([road],planned.surface).size).toBe(0);

  const q=seam(run), frame=run.frame;
  const at=(s:number,side=0)=>({x:q.x+s*frame.nx+side*frame.u,z:q.z+s*frame.nz+side*frame.v});
  const all=[f.page,f.road,owner(q),owner(at(-3)),owner(at(1.3))];
  const pages=all.filter((p,i)=>all.findIndex(other=>other.x===p.x&&other.z===p.z)===i);
  const engine=openVectorGeneration(map);
  for(const lod of [0,1,2] as const){
    const records=await Promise.all(pages.map(page=>engine.page({page,lod})));
    expect(records.flatMap(r=>r.issues)).toEqual([]);
    const stock=[...new Map<string,Instance>(records.flatMap(r=>r.instances.map(i=>[i.id,i] as const))).values()];
    expect(stock.some(p=>p.id===road.id)).toBe(true);
    const ground=new ResidentGround({center:owner(q),radius:1,instances:stock});
    let feet=0,previous:number[]=[];
    for(let s=-2.2;s<=1.35;s+=.065){
      const heights:number[]=[];
      for(const row of [-.47,0,.47]){
        const v=at(s,row), m=ground.sample(v.x,v.z,run.kerb.top);
        expect(m?.kind,JSON.stringify({seed:f.seed,lod,s,row,m})).toBe("walk");
        if(!m)throw Error("Missing walk surface");
        const old=previous[heights.length];
        if(old!==undefined)expect(Math.abs(m.y-old)).toBeLessThan(.042);
        heights.push(m.y);feet++;
      }
      previous=heights;
    }
    const start=at(-2.2), y=ground.sample(start.x,start.z,run.kerb.top)?.y;
    const yaw=Math.atan2(frame.nx,frame.nz);
    const walker=y===undefined?undefined:standAt(ground,{...start,y,yaw});
    if(!walker)throw Error("Public approach cannot stand on its entry surface");
    let p=walker;
    for(let i=0;i<36;i++){
      const n=stepWalk(ground,p,{forward:1,right:0,yaw,running:false},.055);
      expect(n.blocked).toBe(false);
      p=n;
    }
    expect(Math.hypot(p.x-start.x,p.z-start.z)).toBeGreaterThan(3.1);
    // Two tyre contacts along the unmodified carriageway, separate from the walk.
    const {a,b}=signed, len=Math.hypot(b.x-a.x,b.z-a.z);
    const ux=(b.x-a.x)/len,uz=(b.z-a.z)/len,nx=uz,nz=-ux;
    const centre=(link.walks[0]-link.walks[1])/2;
    const pointAlong=(q.x-a.x)*ux+(q.z-a.z)*uz;
    let wheels=0;
    for(let s=pointAlong-2.7;s<pointAlong+2.7;s+=.12)
      for(const w of [-.68742,.68742]){
        const l=centre+w,x=a.x+ux*s+nx*l,z=a.z+uz*s+nz*l;
        expect(ground.sample(x,z,5.08)?.kind).toBe("road");wheels++;
      }
    expect(wheels).toBeGreaterThan(84);
    expect(feet).toBeGreaterThan(154);
    ground.dispose();
  }
}, 65_000);
