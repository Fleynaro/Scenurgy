import { openVectorGeneration,owner,pageBounds,type VectorMap,type Bounds,type XZ,createResolver } from '@scenurgy/generation-pack';
import { surfaceFor } from '@scenurgy/generation-pack/terrain';
import assert from "node:assert/strict";
import { it } from "vitest";
import { validateMap } from "@scenurgy/generation-pack/authoring";
import { caveReservations, prepareExcavations } from "@scenurgy/generation-pack/terrain";
import { frontages, publicWay, streets } from "@scenurgy/generation-pack/urban";
/* eslint-disable no-restricted-imports -- Verify original survey and the receiving public slot. */
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import type { PageInput } from "../../../asset-packs/generation/contracts";
import { SurfaceGrid } from '../../../apps/client/games/drive/surface';
import { russiaWorldExamples } from '../../../apps/client/generation/russia-world-examples';
import { offset } from '../../../asset-packs/generation/urban/metric';
const example=russiaWorldExamples.find(x=>x.map.seed===23041&&!x.map.context?.winter);
if(!example)throw new Error('Missing River town');
const base=example.map;
const rect=(x:number,z:number,u:number,v:number)=>[{x,z},{x:u,z},{x:u,z:v},{x,z:v}];
const mixed:VectorMap={...base,seed:23119,features:[...base.features.map(f=>
 f.kind==="line"&&f.role==="river"?{...f,width:(f.width??42)+1.4,points:f.points.map((p,i)=>i===3?{x:p.x+2.15,z:p.z+.55}:p)}:
 f.id==="West-quay"?{...f,context:{...f.context,riverfront:.84,urbanDetail:.76}}:f),
  { id:'Mixed-west-hills',kind:'area',role:'context',priority:2,points:rect(-395,-170,82,111),context:{ region:'american',density:.42,urbanRelief:1 } },
  { id:'Lakeside-green',kind:'area',role:'lake',points:[{x:14,z:140},{x:39,z:132},{x:55,z:154},{x:32,z:170},{x:13,z:162}] },
]};
const widths=new Map<number,number>();
it("serves two authored landscapes through an existing signed and playable bank joint",async()=>{
for(const map of [base,mixed]){
  assert.deepEqual(validateMap(JSON.parse(JSON.stringify(map))).issues,[]);
  const gen=openVectorGeneration(map),surface=surfaceFor(map),page={x:2,z:0};
  const result=await gen.page({page,lod:1});
  assert.deepEqual(result.issues,[]);
  const walks=result.instances.filter(w=>w.params?.layout==="lower-riverwalk");
  assert(walks.length>0,"No lower physical walk for "+map.seed);
  const grid=new SurfaceGrid(pageBounds(page));
  for (const occ of result.instances) for(const mesh of occ.meshes)Array.from(grid.add(occ,mesh));
  let best=0;
  for(const w of walks){
    const base=JSON.parse(w.id)[1], upper=result.instances.find(i=>i.id===base+":width");
    const mesh=w.meshes.find(m=>m.part==="lower-quay"), top=mesh?.surfaces?.find(p=>p.part==="lower-quay.walk");
    assert(mesh&&top&&upper);
    assert.equal(w.yaw,0);
    const plan=JSON.parse(String(w.params?.sections)) as readonly (readonly [number,number,number,number,number,number])[];
    const a=plan[0], b=plan.at(-1);
    assert(a&&b&&b[4]<-.62);
    const mid={x:w.at.x+(a[0]+a[2])/2,z:w.at.z+(a[1]+a[3])/2};
    const toe=offset(upper.at,upper.yaw,0,Number(upper.params?.depth)/2);
    assert(Math.hypot(mid.x-toe.x,mid.z-toe.z)<.00003,"Deck opening misplaced");
    assert(Math.abs(w.at.y-Number(upper.at.y))<1e-5,"Upper joint popped");
    const wet=plan.map(q=>surface.wetDistance({x:w.at.x+(q[0]+q[2])/2,z:w.at.z+(q[1]+q[3])/2}));
    let vertices=0,winding=Infinity,minClear=Infinity,maxClear=0,rigid=0,minWidth=Infinity;
    for(let i=0;i<plan.length;i++){
      const q=plan[i],p=plan[i-1];
      assert(q);
      const width=Math.hypot(q[0]-q[2],q[1]-q[3]);
      minWidth=Math.min(minWidth,width);
      if(p)rigid=Math.max(rigid,Math.abs(p[4]-q[4])/Math.min(Math.hypot(p[0]-q[0],p[1]-q[1]),Math.hypot(p[2]-q[2],p[3]-q[3])));
    }
    const p=(n:number)=>({x:w.at.x+Number(mesh.positions[n*3]),y:w.at.y+Number(mesh.positions[n*3+1]),z:w.at.z+Number(mesh.positions[n*3+2])});
    for(let i=top.firstIndex;i<top.firstIndex+top.indexCount;i+=3){
      const a=p(Number(mesh.indices[i])),b=p(Number(mesh.indices[i+1])),c=p(Number(mesh.indices[i+2]));
      const area=(b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z);
      winding=Math.min(winding,area);
      assert(area>1e-5,"Folded surface");
      for(const q of [a,b,c,{x:(a.x+b.x+c.x)/3,y:(a.y+b.y+c.y)/3,z:(a.z+b.z+c.z)/3}]){
        const air=q.y-surface.groundAt(q);
        assert(surface.waterAt(q)===undefined,"Bleeds into water");
        assert(surface.riverfrontAt(q)>=.4199,"Overhang onto natural bank");
        minClear=Math.min(air,minClear);maxClear=Math.max(air,maxClear);
        if(owner(q).x===page.x&&owner(q).z===page.z){
          const support=grid.sample(q.x,q.z);
          if(q!==a&&q!==b&&q!==c)
            assert(support?.kind==="walk"&&Math.abs(q.y-support.y)<.00009,"Surface not physical");
        }
        vertices++;
      }
    }
    assert(rigid<=.0853);
    assert(minClear>=-.00002&&maxClear<=.861);
    assert(w.at.z<128 && mesh.positions.some((n,k)=>k%3===2&&Number(n)+w.at.z>128)||map.seed!==23041);
    best=Math.max(best,top.indexCount/3);
    assert.equal(mesh.indices.length/3,292);
    assert(vertices>=690);
    assert(Math.min(...wet)>=9);
    assert(maxClear>=0);
    widths.set(map.seed,minWidth);
    console.log("LowerWalk",JSON.stringify({seed:map.seed,at:w.at,vertices,minWidth,rigid,drop:-b[4],winding,maxClear}));
  }
  assert(best>=120,"Physical walking course missing");
}
assert((widths.get(base.seed)??0)>(widths.get(mixed.seed)??0)+.07);
assert(surfaceFor(mixed).waterAt({x:30,z:152})!==undefined);
},16000);

function survey(drawing:VectorMap,z:number) {
  const page={x:2,z}, {prepared,issues}=prepareMap(drawing);
  assert(prepared&&!issues.length);
  const excavations=prepareExcavations(prepared.map,prepared.featuresFor);
  const at=(bounds:Bounds,local=prepared.featuresFor(bounds))=>{
    const surface=surfaceFor(local,excavations);
    return {bounds,map:local,surface,reservations:caveReservations(local,surface),...(prepared.protectedLand&&{protectedLand:prepared.protectedLand})};
  };
  const surveyAt=(p:XZ)=>{const page=owner(p);return at(pageBounds(page),prepared.forPage(page));};
  const box=at(pageBounds(page),prepared.forPage(page));
  const input:PageInput={...box,lod:1,page,resolve:createResolver([],{domain:"exterior"}),contextAt:prepared.contextAt};
  const plan=streets({...input,surveyAt,transitAt:at},box.surface);
  assert.deepEqual(plan.issues,[]);
  return frontages(plan,publicWay(plan,input,box.surface).layout,box.surface);
}

it("keeps a cross-page delivery exact and declines a higher-priority quiet shore",()=>{
  const owners=survey(base,0).filter(p=>p.id.includes("lower-riverwalk"));
  const shared=owners.find(l=>l.bounds.min.z<128&&l.bounds.max.z>128);
  assert(shared?.parkWalk,"Missing signed shared descent");
  const next=survey(base,1).find(p=>p.id===shared.id);
  assert.deepEqual(next?.parkWalk,shared.parkWalk);
  const zero:VectorMap={...base, features:[...base.features,{
    id:"Quiet-lower-bank",kind:"area",role:"context",priority:3,
    points:rect(327,91,386,144),context:{riverfront:0},
  }]};
  const denied=survey(zero,0);
  assert(!denied.some(p=>p.id===shared.id),"Higher-priority bank opt-out was bypassed");
  assert(survey(base,0).some(p=>p.id===shared.id),"Opt-out polluted the existing world");
  const before=surfaceFor(base),after=surfaceFor(zero);
  for(const z of [91,103,116,132,142])for(const x of [342,360,382,410])
    assert.equal(before.waterAt({x,z}),after.waterAt({x,z}),"Dry works moved a signed waterline");
},12000);
