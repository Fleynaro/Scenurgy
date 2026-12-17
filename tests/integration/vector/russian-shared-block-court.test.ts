import { strict as check } from "node:assert";
import { it } from "vitest";
import { openVectorGeneration, type Instance, type Lod, type XZ } from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
// eslint-disable-next-line no-restricted-imports -- check the installed local-space contact surfaces.
import { offset, relative } from "../../../asset-packs/generation/urban/metric";

const page={x:1,z:-2};
const example=(suffix:string)=>{
  const found=russiaWorldExamples.find(s=>s.name.endsWith(suffix));
  check.ok(found,suffix);
  return found.map;
};
const source=example("Seeded panel estates");
const roadPage={min:{x:128,z:-256},max:{x:256,z:-128}};
const meshGrid=(meshes:readonly Instance[])=>{
  const out = new SurfaceGrid(roadPage);
  for(const i of meshes)for(const m of i.meshes)Array.from(out.add(i,m));
  return out;
};

async function verify(lod:Lod,marked=true){
  const map=marked?source:{...source,context:{...source.context,parkingMarkings:0}};
  const result=await openVectorGeneration(map).page({page,lod});
  check.deepEqual(result.issues,[]);
  const decks=result.instances.filter(i=>i.id.includes("shared-court")&&i.params?.layout==="long-estate-parking");
  check.equal(decks.length,1);
  const deck=decks[0]!;const prefix=deck.id.slice(0,-"parking".length);
  check.equal(deck.params?.bays,8);
  check.equal(deck.parking?.estimatedDwellings,75);
  check.equal(deck.parking?.placed,8);
  check.equal(deck.meshes.some(m=>m.part==="estate-stall-lines"),marked);
  const group=result.instances.filter(i=>i.id.startsWith(prefix));
  const homes=group.filter(i=>i.classId==="apartment");
  check.deepEqual(homes.map(i=>[i.providerId,i.params?.sections,i.params?.floors]),
    [["russia.khrushchyovka",2,5],["russia.khrushchyovka",3,5]]);
  check.equal(group.some(i=>["vehicle","automobile","animal","human"].includes(i.classId)),false);
  const get=(name:string)=>{
    const item=group.find(i=>i.id===prefix+name);
    check.ok(item,name);
    return item;
  };
  const garden=get("yard-lawn"),play=get("yard-play"),entry=get("yard-access"),rest=get("yard-rest");
  check.ok(Number(garden.params?.width)*Number(garden.params?.depth)>6);
  check.ok(play.meshes.some(m=>m.stock==="rubber"));
  check.equal(get("yard-seat").classId,"bench");
  check.ok(["play-slide","climbing-frame"].includes(get("yard-activity").classId));
  const measured=meshGrid(result.instances.filter(i=>i===deck||["road","junction","entry-apron"].includes(i.classId)));
  const run=Number(deck.params?.run),apron=Number(deck.params?.apron),y=deck.at.y+.23;
  const pivot=(run-2.16-apron)/2,u=(s:number,q:number)=>offset(deck.at,deck.yaw,q,pivot-s);
  const height=(s:number,q:number)=>{
    const p=u(s,q);return measured.sample(p.x,p.z,y);
  };
  // Same native road bank, a raised crossing, and then the internal
  // aisle. The approach is not an invented or disconnected road spur.
  let drive=0,walk=0;
  for(const q of [-.78,.78]){
    let prev:number|undefined;
    for(let s=-2.16-apron-3.0;s<run-1.65;s+=.04){
      const contact=height(s,q);
      check.ok(contact&&["road","walk"].includes(contact.kind),JSON.stringify({s,q,contact,lod}));
      if(prev!==undefined)check.ok(Math.abs(contact.y-prev)<.032,JSON.stringify({s,q,prev,y:contact.y,lod}));
      prev=contact.y;
      if(contact.kind==="road")drive++;else walk++;
    }
  }
  check.ok(drive>1100&&walk>20);
  // Whole compact-car footprints, not painted centres. Both curbside
  // banks and all eight native hard stalls retain a usable paved width.
  for(const side of [-1,1])for(let n=0;n<4;n++)
    for(let ds=-2.15;ds<=2.15;ds+=.10)for(const q of [3.46,3.78,4.36,4.94,5.26]){
      const h=height(2.71+n*5.56+ds,side*q);
      check.ok(h?.kind==="road"&&Math.abs(h.y-y)<.009,JSON.stringify({n,ds,q,side,lod,h}));
    }

  // Reproducible compact-car K-turn, found offline without placing cars
  // in the generated page. Both banks are treated as already occupied.
  // Replay at 4.25 cm stations with a 4.29 m steering radius and native
  // ground probes, rather than trusting a painted turnaround rectangle.
  let rearS=run-9,rearQ=0,heading=0,swept=0;
  const turnBook=[[1,0,1],[1,-.7,1],[1,-1,8],[-1,1,8],[1,-1,9]] as const;
  for(const [gear,scale,sections] of turnBook)for(let step=0;step<sections*12;step++){
    const d=gear*.0425,k=scale/4.29,next=heading+k*d;
    rearS+=k===0?d*Math.cos(heading):(Math.sin(next)-Math.sin(heading))/k;
    rearQ+=k===0?d*Math.sin(heading):(Math.cos(heading)-Math.cos(next))/k;
    heading=next;
    const c=Math.cos(heading),f=Math.sin(heading);
    for(const axle of [0,2.424])for(const track of [-.68742,.68742]){
      const h=height(rearS+axle*c-track*f,rearQ+axle*f+track*c);
      check.ok(h?.kind==="road"&&Math.abs(h.y-y)<.011);
    }
    const nose=3.258,tail=1.227,bodyHalf=.96,halfLength=(nose+tail)/2;
    const centerS=rearS+(nose-tail)*c/2,centerQ=rearQ+(nose-tail)*f/2;
    for(const end of [-tail,nose])for(const width of [-bodyHalf,bodyHalf]){
      const s=rearS+end*c-width*f,q=rearQ+end*f+width*c;
      check.ok(s<run-.67&&Math.abs(q)<5.60);
      const h=height(s,q);
      check.ok(!h||h.y<y+.038,"body brushed a raised native edge");
    }
    for(const side of [-1,1])for(let n=0;n<4;n++){
      const ds=centerS-(2.71+n*5.56),dq=centerQ-side*4.36;
      const axes=[[1,0],[0,1],[c,f],[-f,c]] as const;
      check.ok(axes.some(([a,b])=>Math.abs(ds*a+dq*b)>=
        halfLength*Math.abs(c*a+f*b)+bodyHalf*Math.abs(-f*a+c*b)+2.035*Math.abs(a)+.90*Math.abs(b)+.055),
        "turn overlapped an occupied stall");
    }
    swept++;
  }
  check.equal(swept,324);
  check.ok(Math.abs(Math.PI+heading)<Math.PI/36&&Math.abs(rearQ)<.95);

  const gardenHand=Math.sign(relative(deck.at,deck.yaw,entry.at).x);
  const bearing=meshGrid(group.filter(i=>i!==deck));
  let feet=0;
  function walkLine(a:XZ,b:XZ,side:number){
    const steps=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.06);
    for(let n=0;n<=steps;n++){
      const f=steps?n/steps:0,p={x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f};
      const h=bearing.sample(p.x,p.z,y);
      check.ok(h?.kind==="walk"&&Math.abs(h.y-y)<.012,JSON.stringify({p,h,lod}));
      check.ok(relative(deck.at,deck.yaw,p).x*side>6.7,"the residents' walk entered the motor court");
      feet++;
    }
  }
  for(const hand of [-1,1]){
    const path=get("path"+String(hand));
    const project=(p:XZ)=>offset(path.at,path.yaw,0,relative(path.at,path.yaw,p).z);
    const spurs=group.filter(i=>i.id.startsWith(prefix+"stair"+String(hand)+"."));
    check.equal(spurs.length,hand<0?2:3);
    for(const stair of spurs)walkLine(stair.at,project(stair.at),hand);
    if(hand===gardenHand){
      walkLine(project(spurs[0]!.at),project(entry.at),hand);
      walkLine(project(entry.at),entry.at,hand);
      const z=relative(path.at,path.yaw,entry.at).z;
      const x=relative(path.at,path.yaw,rest.at).x;
      const corner=offset(path.at,path.yaw,x-gardenHand*.64,z);
      walkLine(entry.at,corner,hand);
      walkLine(corner,rest.at,hand);
    }
  }
  check.ok(feet>430);
  return {lod,marked,drive,walk,feet,swept,parking:deck.parking,centre:deck.at};
}
for(const lod of [0,1,2] as const)
  it("supports all eight stalls and all five door spurs with real surface contact, LOD "+String(lod),async()=>{
    console.log("SHARED_COURT_CONTACT",JSON.stringify(await verify(lod)));
  },55_000);
it("keeps all eight usable stalls when the editor sets unmarked asphalt",async()=>{
  console.log("SHARED_COURT_CONTACT",JSON.stringify(await verify(1,false)));
},55_000);

it("leaves existing commercial and construction frontages intact on the sports district",async()=>{
  const map=example("District sports square");
  const out=await openVectorGeneration(map).page({page:{x:-2,z:0},lod:2});
  check.deepEqual(out.issues,[]);
  check.ok(out.instances.some(i=>i.classId==="commercial"));
  check.ok(out.instances.some(i=>i.classId==="tower-crane"));
  check.ok(!out.instances.some(i=>i.id.includes("shared-court")));
},55_000);
