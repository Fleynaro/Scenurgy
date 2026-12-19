import assert from "node:assert/strict";
import { it } from "vitest";
import { openVectorGeneration, pageBounds, type Instance, type Lod, type PageResult } from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { offset } from "../../../asset-packs/generation/urban/metric";

const world = (name:string) => {
  const e=russiaWorldExamples.find(f=>f.name.endsWith(name));
  assert(e);return e.map;
};
const stopPart=/^tram\.\d+\.(inbound|outbound)\.(tactile|pole|flag|route|rib\.\d+)$/;
const roads=(r:PageResult)=>r.instances.filter(i=>["road","bridge","junction","terrain","entry-apron","public-paving"].includes(i.classId));

function extents(item:Instance, part=stopPart){
  return item.meshes.flatMap(m=>(m.surfaces??[]).filter(s=>part.test(s.part)).map(s=>{
    let left=Infinity,right=-Infinity,back=Infinity,fore=-Infinity,hi=-Infinity,lo=Infinity;
    for(let i=s.firstIndex;i<s.firstIndex+s.indexCount;i++){
      const k=3*Number(m.indices[i]),x=Number(m.positions[k]),y=Number(m.positions[k+1])+item.at.y,z=Number(m.positions[k+2]);
      left=Math.min(left,x);right=Math.max(right,x);back=Math.min(back,z);fore=Math.max(fore,z);lo=Math.min(lo,y);hi=Math.max(hi,y);
    }
    return {id:s.part,left,right,back,fore,lo,hi};
  }));
}

function clientContact(r:PageResult,pad=0){
  const native=pageBounds(r.page);
  // A retained route occurrence may extend across its owner page. Keep
  // the same actual meshes in the same Drive sampler for both approaches.
  const bounds={min:{x:native.min.x-pad,z:native.min.z-pad},max:{x:native.max.x+pad,z:native.max.z+pad}};
  const ground=new SurfaceGrid(bounds),motor=new SurfaceGrid(bounds);
  for(const i of roads(r))for(const m of i.meshes){
    for(const _ of ground.add(i,m)){}
    if(m.material==="routes:road"||m.material==="routes:verge")for(const _ of motor.add(i,m)){}
  }
  return {ground,motor};
}

it("anchors real curb stops to the existing sidewalks of two through routes at Near and Mid",async()=>{
  for(const [map,page] of [
    [world("Tram service yard"),{x:-2,z:-2}],
    [world("Metropolitan sports esplanade"),{x:-2,z:1}],
  ] as const){
    const scene=openVectorGeneration(map);
    const witnesses=[];
    for(const lod of [0,1,2] as const satisfies readonly Lod[]){
      const r=await scene.page({page,lod});
      assert.deepEqual(r.issues,[]);
      const {ground,motor}=clientContact(r);
      let marks=0, contacts=0;
      const hits=[];
      const trams=r.instances.filter(i=>i.params?.tram===true);
      assert(trams.length>0);
      const spans=lod===2 ? undefined : clientContact(r,128);
      for(const i of trams){
        assert(i.meshes.every(m=>!m.surfaces?.some(s=>s.part.endsWith(".island"))));
        const fittings=extents(i);
        const tactile=fittings.filter(x=>x.id.endsWith(".tactile"));
        const actualFeet=extents(i,/^tram\.\d+\.support\.\d+\.(left|right)\.socket$/);
        assert.equal(tactile.length,i.params?.tramStops);
        for(const f of tactile){
          const side=Math.sign(f.left+f.right);
          const feet=actualFeet.filter(x=>Math.sign(x.left+x.right)===side);
          assert(feet.length>0&&spans);
          const poles=fittings.filter(x=>x.id.replace(/\.pole$/,"")===f.id.replace(/\.tactile$/,""));
          assert.equal(poles.length,1);
          for(const p of [f,...poles])for(const a of feet)
            assert(p.left>=a.right-.0001||a.left>=p.right-.0001||p.fore<=a.back+.0001||a.fore<=p.back+.0001,
              JSON.stringify({map:map.seed,lod,id:i.id,p,a}));
          // Use actually emitted fixtures (including the standard pole feet)
          // and sample a straight open 1.2 m route past them and the stop.
          const obstacles=[...feet,...poles];
          const z0=Math.min(f.back,...feet.map(x=>x.back))-.3;
          const z1=Math.max(f.fore,...feet.map(x=>x.fore))+.3;
          const center=side*(f.left+f.right)/2;
          const lanePass=Array.from({length:62},(_,k)=>center-.4+k*.04).some(x=>{
            const a=Math.min(side*x,side*(x+1.2)),b=Math.max(side*x,side*(x+1.2));
            if(obstacles.some(o=>a<o.right&&o.left<b&&z0<o.fore&&o.back<z1))return false;
            for(const u of [a,(a+b)/2,b])for(let k=0;k<31;k++){
              const p=offset(i.at,i.yaw,u,z0+(z1-z0)*k/30);
              if(spans.ground.sample(p.x,p.z,f.hi)?.kind!=="walk"||spans.motor.sample(p.x,p.z,f.hi))return false;
            }
            return true;
          });
          assert(lanePass,JSON.stringify({map:map.seed,lod,id:i.id,marker:f,obstacles}));
          marks++;
          hits.push([i.id,f.id,f.left,f.right,f.back,f.fore].map(v=>typeof v==="number"?Math.round(v*1000):v));
          // At every marker edge, on both longitudinal approaches, and
          // under the physical sign, use the real client support sampler.
          const samples=[
            ...[f.left+.012,(f.left+f.right)/2,f.right-.012].flatMap(x=>
              [f.back-.35,f.back+.12,(f.back+f.fore)/2,f.fore-.12,f.fore+.35].map(z=>({x,z,stop:true}))),
            ...fittings.filter(x=>x.id.replace(/\.pole$/,"")===f.id.replace(/\.tactile$/,"")).map(x=>({
               x:(x.left+x.right)/2,z:(x.back+x.fore)/2,stop:false,
            })),
          ];
          for(const {x,z,stop} of samples){
            const p=offset(i.at,i.yaw,x,z),h=ground.sample(p.x,p.z,f.hi);
            assert(h?.kind==="walk",JSON.stringify({map:map.seed,lod,id:i.id,p,h,f}));
            assert.equal(motor.sample(p.x,p.z,f.hi),undefined);
            if(stop)assert(f.hi-h.y>=0&&f.hi-h.y<.012);
            contacts++;
          }
        }
      }
      if(lod!==2) {
        assert(marks>=2&&contacts>=32,JSON.stringify({map:map.seed,lod,marks,contacts}));
        witnesses.push(hits.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
      } else assert.equal(marks,0);
    }
    assert.deepEqual(witnesses[0],witnesses[1]);
  }
},30000);

it("omits the former unsupported islands on four-lane Capital avenue and preserves its motor and rail stock",async()=>{
  const map=world("Capital avenue"),page={x:-2,z:-3},scene=openVectorGeneration(map);
  for(const lod of [0,1,2] as const satisfies readonly Lod[]){
    const r=await scene.page({page,lod});
    assert.deepEqual(r.issues,[]);
    const wide=r.instances.filter(i=>i.classId==="road"&&i.params?.width===18&&i.params?.tram===true);
    assert(wide.length);
    const {motor}=clientContact(r);
    const through=wide.find(i=>Math.abs(i.at.x+146)<21&&Math.abs(i.at.z+378)<12);
    assert(through);
    for(const i of wide){
      assert.equal(i.params?.tramStops,0);
      assert.equal(extents(i).length,0);
      assert(i.meshes.some(m=>m.surfaces?.some(s=>s.part.endsWith(".head"))));
      assert(i.meshes.every(m=>!m.surfaces?.some(s=>s.part.endsWith(".island"))));
    }
    for(const x of [-6.4,-4.8,-3.25,-1.6,1.6,3.25,4.8,6.4]){
      const p=offset(through.at,through.yaw,x,0),contact=motor.sample(p.x,p.z,5.08);
      assert(contact?.kind==="road",JSON.stringify({lod,x,p,contact}));
      assert(Math.abs(contact.y-5.08)<.001);
    }
  }
},18000);

it("does not create stops or trams for a compact mixed-area page without a service",async()=>{
  const city=world("American and Russian districts");
  const page=await openVectorGeneration(city).page({page:{x:-1,z:-1},lod:1});
  assert.deepEqual(page.issues,[]);
  assert(page.instances.some(i=>i.classId==="road"));
  assert(page.instances.every(i=>!i.params?.tram&&extents(i).length===0));
},12000);
