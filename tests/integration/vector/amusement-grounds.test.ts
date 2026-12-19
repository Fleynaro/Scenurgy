import { strict as check } from "node:assert";
import { it } from "vitest";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import type { Lod, Resolve, XZ } from "../../../asset-packs/generation/contracts";
import { placeCourt, resolveSite } from "../../../asset-packs/generation/urban/amusement/court";
import { footprint, type Part } from "../../../asset-packs/generation/urban/amusement/landscape";
import { createResolver } from "../../../asset-packs/generation/resolver";
import { pavingProvider } from "../../../asset-packs/generation/urban/forecourt";

const drawing=[{region:"russia",seed:1104},{region:"american",seed:1706}] as const;
const epsilon=.00015;

/** Intersections happen only at end faces. Probe real mesh support on five
 * cross-sections of each possible junction instead of trusting AABB overlap. */
function join(a:Part,b:Part,surface:SurfaceGrid):boolean {
  const A=footprint(a), B=footprint(b);
  for(const axis of ["x","z"] as const){
    let edge:number|undefined;
    if(Math.abs(A.max[axis]-B.min[axis])<=epsilon) edge=A.max[axis];
    if(Math.abs(B.max[axis]-A.min[axis])<=epsilon) edge=B.max[axis];
    if(edge===undefined)continue;
    const cross=axis==="x"?"z":"x";
    const low=Math.max(A.min[cross],B.min[cross]),high=Math.min(A.max[cross],B.max[cross]);
    if(high-low<2.2-epsilon)continue;
    for(const span of [-.92,-.46,0,.46,.92])
      for(const across of [-.08,-.015,0,.015,.08]){
        const station=(low+high)/2+span;
        const p:XZ=axis==="x"?{x:edge+across,z:station}:{x:station,z:edge+across};
        const level=surface.sample(p.x,p.z);
        check.ok(level?.kind==="walk"&&Math.abs(level.y-.05)<.0002,
          JSON.stringify({parts:[a.key,b.key],p,level}));
      }
    return true;
  }
  return false;
}

for(const {region,seed} of drawing) it("connects full native district grounds in "+region,async()=>{
  const resolve:Resolve=createResolver([pavingProvider],{domain:"exterior"});
  const request={seed,classId:"amusement-court",id:"held-out-ground",
    context:{region,era:"modern",landUse:"mixed",density:.48,urbanDetail:.76},
    params:{grounds:"district"}} as const;
  const receipts=[];
  for(const lod of [2,1,0] as const satisfies readonly Lod[]){
    const r={...request,lod,...(lod===2&&{reserveLods:true as const})};
    const site=await resolveSite(r,resolve);
    check.ok("children" in site,JSON.stringify(site.issue));
    const nodes=site.children.filter(p=>p.asset.classId==="public-paving");
    const byKey=new Map(site.children.map(p=>[p.key,p]));
    const surface=new SurfaceGrid({min:{x:-128,z:-128},max:{x:128,z:128}});
    for(const course of placeCourt(nodes,r,{x:0,y:0,z:0},0,"signed-park"))
      for(const mesh of course.meshes) Array.from(surface.add(course,mesh));
    const linked=new Set<string>(["park-arrival"]);
    // Start at the external plaza, not the rodeo or queue. Each fixture
    // zone has real continuous paving to its own off-route bearing slab.
    while(true){
      const count=linked.size;
      for(const a of nodes) for(const b of nodes)
        if(linked.has(a.key)&&!linked.has(b.key)&&join(a,b,surface))linked.add(b.key);
      if(linked.size===count)break;
    }
    check.deepEqual([...linked].sort(),nodes.map(p=>p.key).sort());
    for(const expected of ["wheel","carousel","park-family-active","park-family-swing","park-family-sand","park-cafe",
      "park-food-pad","park-quiet-seat","park-quiet-focus","park-entry-wing--1","park-entry-wing-1"])
      check.ok(byKey.has(expected),expected);
    check.equal(site.children.some(p=>p.key.startsWith("park-terrace-return")),region==="russia");
    check.equal(byKey.get("park-family-active")?.asset.classId,region==="russia"?"play-slide":"climbing-frame");
    check.equal(byKey.get("park-quiet-focus")?.asset.classId,region==="russia"?"pergola":"fountain");
    check.equal(byKey.get("park-cafe")?.asset.params.tenant,region==="russia"?"cafe":"diner");
    check.ok(site.children.filter(p=>p.key.startsWith("park-grove-")).length>=2);
    for(const tree of site.children.filter(p=>p.key.startsWith("park-grove-"))) check.equal(tree.at.y,0);
    check.equal(byKey.get("park-cafe")?.at.y,0);
    check.ok(site.asset.max.x-site.asset.min.x>64&&site.asset.max.x-site.asset.min.x<=112);
    check.ok(site.asset.max.z-site.asset.min.z>34&&site.asset.max.z-site.asset.min.z<=68);
    const triangles=site.children.flatMap(p=>p.asset.meshes).reduce((sum,m)=>sum+m.indices.length/3,0);
    if(lod===2)check.ok(triangles<45_000,String(triangles));
    console.log("PARK_NATIVE_GROUNDS",JSON.stringify({region,seed,lod,triangles,parts:site.children.length,
      width:site.asset.max.x-site.asset.min.x,depth:site.asset.max.z-site.asset.min.z}));
    receipts.push(site.children.map(({at,yaw,key})=>[key,[at.x,at.y,at.z,yaw].map(n=>Math.round(n*10_000))]));
  }
  check.deepEqual(receipts[0],receipts[1]);
  check.deepEqual(receipts[0],receipts[2]);
},58_000);

it("leaves the original compact recipe untouched and preserves explicit invalid controls",async()=>{
  const region="russia";
  const resolve=createResolver([pavingProvider],{domain:"exterior"});
  const request={seed:32,id:"small-ground",classId:"amusement-court",lod:2,
    context:{region,era:"modern",landUse:"mixed"}} as const;
  const old=await resolveSite({...request,params:{carousel:true}},resolve);
  const compact=await resolveSite({...request,params:{carousel:true,grounds:"compact"}},resolve);
  check.ok("children" in old && "children" in compact);
  check.deepEqual(compact,old);
  check.equal(old.children.some(p=>p.key==="park-arrival"),false);
  const noPlay=await resolveSite({...request,params:{grounds:"district",familyPlay:false}},resolve);
  check.equal(noPlay.issue?.code,"unsupported");
});
