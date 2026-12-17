import { strict as assert } from "node:assert";
import { it } from "vitest";
import { readPacket } from "../../../apps/client/generation/packet";
import { pageBounds } from "@scenurgy/generation-pack/authoring";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import type { ResolveRequest, XZ } from "../../../asset-packs/generation/contracts";
import { polygonsOverlap } from "../../../asset-packs/generation/core/prepare";
import { placeCourt, resolveSite } from "../../../asset-packs/generation/urban/amusement/court";
import { bumperThreshold } from "../../../asset-packs/generation/urban/amusement/dock";
import type { ParkGroundPocket } from "../../../asset-packs/generation/urban/amusement/ground-pockets";
import { footprint } from "../../../asset-packs/generation/urban/amusement/landscape";
import { pavingProvider } from "../../../asset-packs/generation/urban/forecourt";
import { offset } from "../../../asset-packs/generation/urban/metric";
import { createResolver } from "../../../asset-packs/generation/resolver";

const cases=[["russia",1104],["american",1706]] as const;
const bounds={min:{x:-128,z:-128},max:{x:128,z:128}};
const origin={x:0,y:0,z:0};
const overlap=(a:readonly XZ[],b:readonly XZ[])=>polygonsOverlap(
  {id:"first",kind:"area",role:"context",points:a},{id:"second",kind:"area",role:"context",points:b});

for(const [region,seed] of cases)it("preserves a sheltered arena entrance and independent beds in "+region,async()=>{
  const resolve=createResolver([pavingProvider],{domain:"exterior"});
  const canonical:ResolveRequest={classId:"amusement-court",id:"developed-park",seed,lod:2,
    context:{region,era:"modern",landUse:"mixed",density:.45,urbanDetail:.77},
    params:{grounds:"district",bumperCars:true,siteGreens:true}};
  const receipts=[];
  for(const lod of [2,1,0] as const){
    const req={...canonical,lod};
    const r=await resolveSite(req,resolve);
    assert("children" in r && r.groundPockets,JSON.stringify(r.issue));
    const arena=r.children.find(p=>p.key==="park-arena");
    assert(arena && arena.asset.classId==="bumper-cars");
    // Feed the genuinely built children to the same checked renderer
    // wire as a native page. The complete seeded city/terrain route is
    // covered separately; this per-tier asset test catches e.g. a fabric
    // coating contrast lacking its required supported physical stock.
    const page={x:0,z:0};
    const stamp={revision:1,epoch:1,page,lod};
    const instances=placeCourt(r.children,req,{x:64,y:5,z:64},0,"signed-park");
    const result={version:1,page,bounds:pageBounds(page),instances,issues:[],dependencies:[]};
    assert.equal(readPacket({result,stamp,elapsedMs:0},stamp).result.instances.length,r.children.length);
    const port=bumperThreshold(arena.asset);
    assert(port&&port.width===2.65);
    assert.equal(arena.at.y,0);
    const path=r.children.filter(p=>p.asset.classId==="public-paving");
    const surface=new SurfaceGrid(bounds);
    for(const course of placeCourt(path,req,origin,0,"signed-park"))
      for(const m of course.meshes) Array.from(surface.add(course,m));
    // The native arena separately certifies its boarding floor. This
    // probes the visitor's last external steps on the independently
    // installed paving; no collision mode or control is invented inside.
    for(const x of [-1.2,-.8,0,.8,1.2]){
      for(const z of [.005,.095,.29]){
        const q=offset(arena.at,arena.yaw,x,port.reach+z);
        const t=surface.sample(q.x,q.z);
        assert(t?.kind==="walk"&&Math.abs(t.y-.05)<1e-4,JSON.stringify({region,lod,x,z,t}));
      }
    }
    const pockets:readonly ParkGroundPocket[]=r.groundPockets;
    assert(pockets.length>=2&&pockets.length<=6);
    for(const [k,g] of pockets.entries()){
      assert(g.feather>=4&&g.feather<=6.5);
      assert(g.points.length===8);
      for(const other of pockets.slice(k+1))assert.equal(overlap(g.points,other.points),false);
      for(const part of path){
        const {min,max}=footprint(part);
        const prism=[{x:min.x,z:min.z},{x:max.x,z:min.z},{x:max.x,z:max.z},{x:min.x,z:max.z}];
        assert.equal(overlap(g.points,prism),false,JSON.stringify({bed:g.id,path:part.key}));
      }
    }
    if(lod===2){
      const tris=r.children.flatMap(p=>p.asset.meshes).reduce((sum,m)=>sum+m.indices.length/3,0);
      assert(tris<45000,String(tris));
    }
    receipts.push([arena.at,arena.yaw,r.groundPockets]);
  }
  assert.deepEqual(receipts[0],receipts[1]);
  assert.deepEqual(receipts[0],receipts[2]);
},60000);
