import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { openVectorGeneration, pageBounds, type XZ, type VectorMap } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
/* eslint-disable no-restricted-imports -- Verify the same exact editable context that owns native packets. */
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import type { Instance, ProjectedMesh } from "../../../asset-packs/generation/contracts";

const base = russiaWorldExamples.find(x=>x.map.seed===23041 && x.map.context?.winter)?.map;
const mixedBase = russiaWorldExamples.find(x=>x.map.seed===30691)?.map;
if (!base || !mixedBase) throw Error("Editable Russian river/mixed control presets missing");
const winter = base;
const mixed:VectorMap = {...mixedBase,context:{...mixedBase.context,winter:1,snow:.88}};
const east = {x:2,z:0}, mixedWest = {x:-1,z:0}, mixedEast = {x:0,z:0};
const crown = (set:readonly Instance[]) => set.find(i=>i.classId==="snowdrift");
const contact = (set:readonly Instance[]) => set.filter(i=>i.classId==="terrain" || i.classId==="water");
const sampleAt = (i:Instance,m:ProjectedMesh,n:number) => ({
  x:i.at.x + Number(m.positions[n*3]),
  y:i.at.y + Number(m.positions[n*3+1]),
  z:i.at.z + Number(m.positions[n*3+2]),
});
const quiet = (map:VectorMap):VectorMap => ({
  ...map, features:[...map.features, { id:"Winter-local-thaw",kind:"area",role:"context",priority:3,
    points:[{x:251,z:-12},{x:387,z:-12},{x:387,z:139},{x:251,z:139}], context:{snow:0} }],
});

function compareGround(a:readonly Instance[], b:readonly Instance[]) {
  assert.deepEqual(contact(a).map(i=>i.meshes.map(m=>[m.part,m.positions,m.indices])),
    contact(b).map(i=>i.meshes.map(m=>[m.part,m.positions,m.indices])));
}
function compareTravel(a:readonly Instance[], b:readonly Instance[]) {
  const relevant=(i:Instance)=>i.classId==="road"||i.classId==="junction"||i.classId==="bridge";
  assert.deepEqual(a.filter(relevant).map(i=>[i.id,i.at,i.yaw,
    i.meshes.map(m=>[m.part,m.positions,m.indices,m.surfaces])]),
    b.filter(relevant).map(i=>[i.id,i.at,i.yaw,
      i.meshes.map(m=>[m.part,m.positions,m.indices,m.surfaces])]));
}

describe("regional snow deposition in editable cities",()=>{
  it("adds two kinds of relief off clear public routes and dry land at both observer levels",async()=>{
    const world=openVectorGeneration(winter);
    const near=await world.page({page:east,lod:0}), mid=await world.page({page:east,lod:1});
    for(const result of [near,mid])assert.deepEqual(result.issues,[]);
    const a=crown(near.instances),b=crown(mid.instances);
    assert(a&&b&&Number(a.params?.plowed)>=2&&Number(a.params?.wind)>=2,
      JSON.stringify({seed:winter.seed,page:east,near:a?.params,mid:b?.params}));
    assert.deepEqual(a.params,b.params,"Admitted fields should not jump at Near/Mid");
    const prepared=prepareMap(winter).prepared!, terrain=surfaceFor(prepared.forPage(east));
    const box=pageBounds(east), grid=new SurfaceGrid(box);
    // Geometry outcome rather than just a mesh/part label: every visible
    // vertex and face-centre rests over ordinary land, never active paving.
    for(const i of mid.instances) if(i!==b)for(const m of i.meshes)Array.from(grid.add(i,m));
    const checks: XZ[]=[];
    for(const instance of [a,b])for(const mesh of instance.meshes) {
      let exposed=0,border=0,rise=0;
      assert.equal(mesh.surfaces,undefined,"Decorative deposits must not become drive support");
      for(let j=0;j<mesh.indices.length;j+=3){
        const [p,q,r]=[0,1,2].map(n=>sampleAt(instance,mesh,Number(mesh.indices[j+n])));
        assert(p&&q&&r);
        assert((q.z-p.z)*(r.x-p.x)-(q.x-p.x)*(r.z-p.z)>0);
        const c={x:(p.x+q.x+r.x)/3,y:(p.y+q.y+r.y)/3,z:(p.z+q.z+r.z)/3};
        for(const v of [p,q,r,c]){
          assert(v.x>=box.min.x+.35&&v.x<=box.max.x-.35&&v.z>=box.min.z+.35&&v.z<=box.max.z-.35);
          assert.equal(terrain.waterAt(v),undefined);
          assert(terrain.wetDistance(v)>=6.24);
          if(v.y-terrain.groundAt(v)>.04){
            const ground=grid.sample(v.x,v.z);
            assert.equal(ground?.kind,"terrain",JSON.stringify({part:mesh.part,ground,v}));
            assert(Math.abs((ground?.y??Infinity)-terrain.groundAt(v))<.001);
            checks.push(v);exposed++;
          }
          if(v.y-terrain.groundAt(v)<-.038)border++;
          rise=Math.max(rise,v.y-terrain.groundAt(v));
        }
      }
      assert(exposed>24&&border>24&&rise>.28&&rise<1.10);
    }
    const before=checks.map(p=>grid.sample(p.x,p.z));
    for(const m of b.meshes)Array.from(grid.add(b,m));
    assert.deepEqual(checks.map(p=>grid.sample(p.x,p.z)),before,"Snow altered controls/collision");
    const tris=(i:Instance)=>i.meshes.reduce((s,m)=>s+m.indices.length/3,0);
    assert(tris(a)>tris(b)&&tris(a)<=3840&&tris(b)<=960);
    console.log("river snow", JSON.stringify({counts:a.params,near:tris(a),mid:tris(b),dryContacts:checks.length}));
  },16000);

  it("allows explicit local thaw without moving ground, lower riverwalk or the active road/deck",async()=>{
    const before=await openVectorGeneration(winter).page({page:east,lod:1});
    const zero=await openVectorGeneration(quiet(winter)).page({page:east,lod:1});
    assert.deepEqual(zero.issues,[]);
    assert(crown(before.instances)&&!crown(zero.instances),"Exact snow=0 must replace inherited world snow");
    compareGround(before.instances,zero.instances);
    compareTravel(before.instances,zero.instances);
    const roofs=(all:readonly Instance[])=>all.flatMap(i=>i.meshes
      .filter(m=>m.part.includes("roof"))
      .map(m=>[i.id,m.part,m.positions,m.indices] as const));
    const wetRoofs=roofs(before.instances), plainRoofs=roofs(zero.instances);
    assert(wetRoofs.length>0);
    assert.deepEqual(wetRoofs,plainRoofs,"Snow amounts only retint already existing roofs");
    const walk=(l:readonly Instance[])=>l.filter(i=>i.params?.layout==="lower-riverwalk");
    assert(walk(before.instances).length>=1);
    assert.deepEqual(walk(before.instances).map(w=>w.meshes.map(m=>[m.positions,m.indices])),
      walk(zero.instances).map(w=>w.meshes.map(m=>[m.positions,m.indices])));
    const far=await openVectorGeneration(winter).page({page:east,lod:2});
    assert.deepEqual(far.issues,[]);
    assert(!crown(far.instances));
  },16000);

  it("keeps a second mixed town local and does not tie accumulation to leaf-off",async()=>{
    const summer:VectorMap={...mixed,context:{...mixed.context,snow:0,winter:0}};
    const bare:VectorMap={...mixed,context:{...mixed.context,snow:0,winter:1}};
    const powder:VectorMap={...mixed,context:{...mixed.context,winter:0}};
    const fresh=await openVectorGeneration(powder).page({page:mixedWest,lod:1});
    const retained=await openVectorGeneration(mixed).page({page:mixedWest,lod:1});
    const american=await openVectorGeneration(mixed).page({page:mixedEast,lod:1});
    assert.deepEqual(fresh.issues,[]); assert.deepEqual(retained.issues,[]); assert.deepEqual(american.issues,[]);
    assert(crown(fresh.instances)&&crown(retained.instances)&&!crown(american.instances),
      JSON.stringify({fresh:crown(fresh.instances)?.params,retained:crown(retained.instances)?.params,
        foreign:crown(american.instances)?.params}));
    assert.deepEqual(crown(fresh.instances)?.meshes,crown(retained.instances)?.meshes);
    for(const map of [summer,bare]) {
      const result=await openVectorGeneration(map).page({page:mixedWest,lod:1});
      assert.deepEqual(result.issues,[]);
      assert(!crown(result.instances));compareGround(result.instances,fresh.instances);
      compareTravel(result.instances,fresh.instances);
    }
  },16000);
});
