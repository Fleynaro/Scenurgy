import { strict as assert } from "node:assert";
import { it } from "vitest";
import { readPacket } from "../../../apps/client/generation/packet";
import { pageBounds } from "@scenurgy/generation-pack/authoring";
import type { ResolveRequest, XZ } from "../../../asset-packs/generation/contracts";
import { boundsOf, pointInPolygon } from "../../../asset-packs/generation/core/geometry";
import { placeCourt, resolveSite } from "../../../asset-packs/generation/urban/amusement/court";
import type { ParkGroundLandscape } from "../../../asset-packs/generation/urban/amusement/ground-pockets";
import { footprint } from "../../../asset-packs/generation/urban/amusement/landscape";
import { pavingProvider } from "../../../asset-packs/generation/urban/forecourt";
import { createResolver } from "../../../asset-packs/generation/resolver";

const cases=[["russia",1104],["american",1706]] as const;
const shoelace=(points:readonly XZ[])=>.5*Math.abs(points.reduce((sum,p,i)=>{
  const near=points[(i+1)%points.length]!;
  return sum+p.x*near.z-p.z*near.x;
},0));
const claimed=(ground:ParkGroundLandscape,p:XZ)=>
  !ground.cuts.some(q=>pointInPolygon(p,q))&&ground.lobes.some(l=>pointInPolygon(p,l.points));

/** Compare useful connected patches after exclusions, not submitted
 * polygons or AABBs. A narrow pedestrian ribbon can separate grass; no
 * whole-plan topology claim follows from overlapping bounding boxes. */
function largest(points:Set<string>) {
  const queue=[...points],visited=new Set<string>();
  let max=0;
  for(const first of queue) {
    if(visited.has(first))continue;
    const component=[first];
    visited.add(first);
    for(const k of component){
      const [x=0,z=0]=k.split(":").map(Number);
      for(const q of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]]){
        const id=q.join(":");
        if(points.has(id)&&!visited.has(id)){visited.add(id);component.push(id);}
      }
    }
    max=Math.max(max,component.length);
  }
  return max;
}

for(const [region,seed] of cases)it("lays out connected, useful "+region+" park ground and shading",async()=>{
  const resolve=createResolver([pavingProvider],{domain:"exterior"});
  const canonical:ResolveRequest={classId:"amusement-court",id:"developed-park",seed,lod:2,
    context:{region,era:"modern",landUse:"mixed",density:.45,urbanDetail:.77},
    params:{grounds:"district",bumperCars:true,siteGreens:true}};
  const manifests=[];
  for(const lod of [2,1,0] as const){
    const req={...canonical,lod};
    const built=await resolveSite(req,resolve);
    assert("children" in built && built.groundPockets && built.groundLandscape,JSON.stringify(built.issue));
    const structure=built.groundLandscape;
    assert.deepEqual(new Set(structure.lobes.map(l=>l.use)),new Set(["meadow","grove","greenway"]));
    const {min,max}=boundsOf([built.asset.min,built.asset.max]);
    assert(max.x-min.x<=112&&max.z-min.z<=68);
    // The new authority cannot alter the admission envelope or extend a
    // previously accepted land use just to include a detached graphic.
    for(const p of structure.lobes.flatMap(l=>l.points))
      assert(p.x>min.x&&p.x<max.x&&p.z>min.z&&p.z<max.z);

    const paved=built.children.filter(p=>p.asset.classId==="public-paving");
    for(const hard of paved.concat(built.children.filter(p=>p.key==="park-arena"||p.key==="park-cafe"))){
      const {min,max}=footprint(hard);
      for(const x of [.06,.24,.5,.73,.94])for(const z of [.06,.24,.5,.73,.94])
        assert(!claimed(structure,{x:min.x+x*(max.x-min.x),z:min.z+z*(max.z-min.z)}),hard.key);
    }

    const bank=structure.lobes.flatMap(l=>l.points);
    const green=new Set<string>();
    const broad=new Set<string>();
    for(let x=Math.floor(min.x);x<max.x;x++) for(let z=Math.floor(min.z);z<max.z;z++){
      const p={x:x+.5,z:z+.5}, id=x+":"+z;
      if(claimed(structure,p))broad.add(id);
      if(broad.has(id)||built.groundPockets.some(l=>pointInPolygon(p,l.points)))green.add(id);
    }
    const tight=built.groundPockets.reduce((sum,l)=>sum+shoelace(l.points),0);
    const coherent=largest(green);
    const planted=built.children.filter(p=>p.key.startsWith("park-cover-crown-"));
    if(lod===2)console.log(JSON.stringify({region,seed,area:green.size,broad:broad.size,contiguous:coherent,
      previous:Math.round(tight),body:[max.x-min.x,max.z-min.z],crowns:planted.map(p=>[p.key,p.at.x,p.at.z]),
      uses:bank.length,cuts:structure.cuts.length}));
    assert(green.size>=2200&&green.size>=1.7*tight,JSON.stringify({region,area:green.size,tight}));
    assert(green.size<.68*(max.x-min.x)*(max.z-min.z),"Soft area replaced the whole native site");
    assert(coherent>=750,"Largest useful planted/lawn territory is still a small isolated bed");
    assert(planted.length>=3&&planted.some(p=>p.key.includes("-grove-"))&&
      planted.some(p=>p.key.includes("-greenway-")),"Expected actual shade along more than one use");
    const page={x:0,z:0},stamp={revision:1,epoch:1,page,lod};
    const instances=placeCourt(built.children,req,{x:64,y:5,z:64},0,"signed-park");
    const result={version:1,page,bounds:pageBounds(page),instances,issues:[],dependencies:[]};
    readPacket({result,stamp,elapsedMs:0},stamp);
    if(lod===2) {
      const triangles=instances.flatMap(i=>i.meshes).reduce((sum,m)=>sum+m.indices.length/3,0);
      assert(triangles<48000,String(triangles));
    }
    manifests.push([structure,planted.map(p=>[p.key,p.at]),built.asset.min,built.asset.max]);
  }
  assert.deepEqual(manifests[0],manifests[1]);
  assert.deepEqual(manifests[1],manifests[2]);
},60000);
