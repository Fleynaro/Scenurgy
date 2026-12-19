import assert from "node:assert/strict";
import { describe,it } from "vitest";
import { openVectorGeneration,pageBounds,type Instance,type ProjectedMesh,type VectorMap } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
/* eslint-disable no-restricted-imports -- Probe source world-space geometry and original terrain contacts. */
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { offset } from "../../../asset-packs/generation/urban/metric";

const example=(name:string)=>{
  const map=russiaWorldExamples.find(x=>x.name.endsWith(name))?.map;
  assert(map);return map;
};
const gardens=example("Kama hillside gardens"),western=example("Western hillside quarter");
const a={x:-2,z:1},b={x:-3,z:1};
const homes=(all:readonly Instance[])=> all.filter(i=>i.meshes.some(m=>m.part==="retained-house-footing"));
const heights=(i:Instance,m:ProjectedMesh)=>Array.from({length:m.positions.length/3},(_,k)=>i.at.y+Number(m.positions[3*k+1]));

describe("native walk and compact foundations on authored suburban slopes",()=>{
  it("places actual house and dining contacts without floating the rear orchard on two authored layouts",async()=>{
    for(const [map,page] of [[gardens,a],[western,b]] as const) {
      const prepared=prepareMap(map).prepared;assert(prepared);
      const land=surfaceFor(prepared.forPage(page)), bounds=pageBounds(page),world=openVectorGeneration(map);
      const result=await world.page({page,lod:1}); assert.deepEqual(result.issues,[]);
      const grid=new SurfaceGrid(bounds), retained=homes(result.instances);
      for(const item of result.instances)for(const m of item.meshes)Array.from(grid.add(item,m));
      assert(retained.length>=3,JSON.stringify({page,homes:retained.length}));
      let nativeEdges=0,walkEnds=0,existingSteps=0,chairs=0,roots=0,checkedGrass=0;
      const decks=[];
      for(const yard of retained){
        const id=yard.id.slice(0,-7),house=result.instances.find(i=>i.id===id&&i.classId==="house");
        const stone=yard.meshes.find(m=>m.part==="retained-house-footing");
        assert(stone&&house);assert(!yard.meshes.some(m=>m.part==="lawn0"));
        const top=Math.max(...heights(yard,stone)),toe=Math.min(...heights(yard,stone));
        decks.push(top);
        assert(Math.abs(top-house.at.y)<.00015);
        assert(top-toe>=.19&&top-toe<=1.68);
        assert(stone.indices.length/3===12);
        const pad=yard.meshes.find(m=>m.part==="retained-table-patio");
        const chair=result.instances.find(i=>i.id===id+":dining");
        assert.equal(!!pad,!!chair);
        if(pad&&chair){
          assert(Math.abs(Math.max(...heights(yard,pad))-chair.at.y)<.00015);
          chairs++;
        }
        const orchard=result.instances.find(i=>i.id===id+":orchard");
        if(orchard&&Math.abs(orchard.at.y-land.groundAt(orchard.at))<.00015)roots++;
        const width=Number(yard.params?.width),depth=Number(yard.params?.depth);
        for(const x of [-.42*width,.42*width]){
          const p=offset(yard.at,yard.yaw,x,-.445*depth),hit=grid.sample(p.x,p.z);
          if(hit?.kind!=="terrain")continue;
          assert(Math.abs(hit.y-land.groundAt(p))<.0002);
          assert.equal(land.waterAt(p),undefined);nativeEdges++;
        }
        // Both sides of the actual apron lip must stay on the original
        // working paved footway. Don't mistake neighbouring horizon land
        // or a slope clipped by this page for a footway claim.
        const end=depth/2;
        const u=offset(yard.at,yard.yaw,0,end-.10),v=offset(yard.at,yard.yaw,0,end+.10);
        const q=grid.sample(u.x,u.z),r=grid.sample(v.x,v.z);
        if(q?.kind==="walk"&&r?.kind==="walk"){
          if(Math.abs(q.y-r.y)<.070)walkEnds++; else existingSteps++;
        }
        const grass=result.instances.find(i=>i.id===id+":sward");
        if(grass)for(const m of grass.meshes)for(let k=0;k<m.positions.length;k+=3) {
          const x=Number(m.positions[k]),z=Number(m.positions[k+2]);
          if(z>-.29*depth || Math.abs(x)<.31*width)continue;
          const p=offset(grass.at,grass.yaw,x,z),height=Number(m.positions[k+1])+grass.at.y;
          if(grid.sample(p.x,p.z)?.kind==="terrain" && Math.abs(height-land.groundAt(p))<.035)checkedGrass++;
        }
      }
      assert(nativeEdges>=4&&walkEnds>=1&&chairs>=1&&roots>=1&&checkedGrass>35,
        JSON.stringify({page,nativeEdges,walkEnds,existingSteps,chairs,roots,checkedGrass}));
      assert(Math.max(...decks)-Math.min(...decks)>.35);
      console.log("Slope gardens",JSON.stringify({page,homes:retained.length,decks,nativeEdges,walkEnds,existingSteps,chairs,roots,checkedGrass}));
    }
  },18000);

  it("retains the graded foundations in all projected levels but honors an explicit flat neighbourhood",async()=>{
    const world=openVectorGeneration(gardens);
    const near=await world.page({page:a,lod:0}),far=await world.page({page:a,lod:2});
    assert.deepEqual(near.issues,[]);assert.deepEqual(far.issues,[]);
    const id=(i:Instance)=>i.id;
    assert(homes(near.instances).length>=4);
    assert.deepEqual(homes(near.instances).map(id),homes(far.instances).map(id));
    for(const n of homes(near.instances)) {
      const f=homes(far.instances).find(i=>i.id===n.id);assert(f);
      assert.deepEqual(n.meshes.filter(m=>m.part.startsWith("retained-")).map(m=>m.positions),
        f.meshes.filter(m=>m.part.startsWith("retained-")).map(m=>m.positions));
    }
    const zero:VectorMap={...western,features:western.features.map(f=>f.id==="Western-hillside"
      ? {...f,context:{...f.context,urbanRelief:0}} : f)};
    const reset=await openVectorGeneration(zero).page({page:b,lod:1});
    assert.deepEqual(reset.issues,[]);
    const point={x:-353,z:173},surface=surfaceFor(zero);
    assert.equal(surface.urbanLiftAt(point),0);
    const found=reset.instances.filter(i=>i.params?.layout==="garden-home"&&i.at.x>-440&&i.at.x<-253&&i.at.z>100&&i.at.z<277);
    assert(found.length>0&&found.every(i=>i.meshes.some(m=>m.part==="lawn0")&&!i.meshes.some(m=>m.part.startsWith("retained-"))));
  },18000);
});
