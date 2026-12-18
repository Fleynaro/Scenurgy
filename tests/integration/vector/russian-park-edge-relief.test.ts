import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { describe, it } from "vitest";
import { openVectorGeneration } from "@scenurgy/generation-pack";
import type { Area, Feature, Instance, Lod, VectorMap, XZ } from "../../../asset-packs/generation/contracts";
import { signedPolygonDistance } from "../../../asset-packs/generation/core/geometry";

const point=(x:number,z:number):XZ=>({x,z});
const terrain=new Set(["terrain","water","grass","tree","flower","shrub","rock","bush","survey"]);
type Options=Readonly<{off?:true; thin?:true; farm?:true; pond?:true; reverse?:true}>;

/** Two editor-style town layouts, not an analytic height fixture. One
 * signed meadow is embedded in the residential edge. The other is an
 * oblique district with no meadow override, beside parallel park banks. */
function drawing(seed:number,mixed:boolean,o:Options={}){
  const p=(x:number,z:number)=>mixed?point(x-5,z-56):point(x,z);
  const q=(x:number,z:number,u:number,v:number)=>[p(x,z),p(u,z),p(u,v),p(x,v)];
  const green:Area={
    id:"Greenway",kind:"area",role:"field",context:{parkPaths:.985,plantCover:.86,cultivation:0,density:0},
    points:mixed?q(35,39,105,80.5):[p(35,39),p(105,39),p(105,60.1),p(35,90.4)],
  };
  const district:Area={
    id:"Garden-quarter",kind:"area",role:"district",
    points:mixed?[p(-86,-17),p(28,0),p(32,138),p(-76,159)]:q(-82,-53,28,137),
    context:{landUse:"residential",density:.355,urbanRelief:o.off?0:1},
  };
  const meadow:Area={
    id:"Garden-sward",kind:"area",role:"field",
    points:[p(-58,-15),p(17,-3),p(10,111),p(-67,95)],
    context:{density:0,plantCover:.92,cultivation:o.farm?1:0},
  };
  // This stroke is substantially thinner than the physical terrain grid.
  const veto:Area={
    id:"Explicitly-flat-garden-strip",kind:"area",role:"context",priority:25,
    context:{urbanRelief:0},points:[p(-28,-10),p(-26.9,-10),p(-22.5,105),p(-23.8,105)],
  };
  const pond:Area={id:"Neighbouring-pond",kind:"area",role:"lake",points:q(-46,51,-30,68)};
  const road=(id:string,a:XZ,b:XZ,width=10):Feature=>({id,kind:"line",role:"road",width,points:[a,b]});
  const features:Feature[]=[
    {id:"Town",kind:"area",role:"settlement",points:q(-171,-148,214,169)},district,green,
    road("Town-square-street",p(19,33),p(118,33)),road("Park-side",p(24,101),p(119,mixed?101:60)),
    road("West-homes",p(-108,-118),p(-100,151),9),
    ...(!mixed?[meadow]:[]),...(o.thin?[veto]:[]),...(o.pond?[pond]:[]),
  ];
  const map:VectorMap={version:1,mode:"exterior",seed,features:o.reverse?[...features].reverse():features,
    context:{region:"russia",era:"modern",density:.32,urbanSpread:0,walkRightDemand:1,walkLeftDemand:1}};
  return {map,district,green,meadow,veto,pond};
}

type Sample = XZ & { y:number };
const key=(x:number,z:number)=>x+":"+z;
const digest=(v:unknown)=>createHash("sha256").update(JSON.stringify(v,(_,x)=> {
  if(!ArrayBuffer.isView(x))return x;
  return [x.constructor.name,x.byteLength,createHash("sha256")
    .update(new Uint8Array(x.buffer,x.byteOffset,x.byteLength)).digest("hex")];
})).digest("hex");

async function survey(map:VectorMap,lod:Lod,reference=false,reverse=false) {
  const job=openVectorGeneration(map,reference?{inlandShoulder:false}:{});
  const pages=[point(-1,-1),point(-1,0),point(0,-1),point(0,0),point(-1,1),point(0,1)];
  const at=new Map<string,Sample>(), hard=new Map<string,Instance>(), soft=new Map<string,Instance>(),
    water=new Map<string,string>(), shared=new Set<string>();
  // Both request orders go through the same mutable revision cache. They
  // still need to emit exactly the same signed heights and valid packets.
  for(const page of reverse?pages.reverse():pages){
    const p=await job.page({page,lod});
    assert.deepEqual(p.issues,[]);
    for(const i of p.instances){
      if(i.classId==="water")water.set(i.id,digest(i));
      if(!terrain.has(i.classId))hard.set(i.id,i);
      if(["tree","grass","flower","shrub"].includes(i.classId))soft.set(i.id,i);
      if(i.classId!=="terrain")continue;
      for(const m of i.meshes)for(let k=0;k+2<m.positions.length;k+=3){
        const x=i.at.x+Number(m.positions[k]),z=i.at.z+Number(m.positions[k+2]),y=i.at.y+Number(m.positions[k+1]);
        const id=key(x,z),old=at.get(id);
        if(old){assert.equal(old.y,y,"owners disagree at "+id);shared.add(id);}
        at.set(id,{x,z,y});
      }
    }
  }
  return {at,hard,soft,water,shared};
}

type Survey=Awaited<ReturnType<typeof survey>>;
function yAt(grid:Survey["at"],p:XZ):number|undefined {
  const x=4*Math.floor(p.x/4),z=4*Math.floor(p.z/4),u=(p.x-x)/4,v=(p.z-z)/4;
  const far=u+v>1;
  const a=grid.get(key(far?x+4:x,far?z+4:z))?.y,b=grid.get(key(x+4,z))?.y,c=grid.get(key(x,z+4))?.y;
  if(a===undefined||b===undefined||c===undefined)return;
  return a+(b-a)*(far?1-v:u)+(c-a)*(far?1-u:v);
}

function difference(before:Survey,after:Survey){
  assert.equal(before.at.size,after.at.size);
  const d=new Map<string,Sample>();
  for(const [id,p] of after.at){
    const b=before.at.get(id);
    assert(b,"unexpected terrain station "+id);
    assert(p.y>=b.y-1e-5,"the pass is a dry land shoulder, not an excavation");
    const rise=p.y-b.y;
    if(rise>1e-5)d.set(id,{...p,y:rise});
  }
  return d;
}

function rigid(before:Survey,after:Survey) {
  const sig=(objects:Survey["hard"])=>[...objects].map(([id,o])=>[id,digest(o)]).sort();
  assert.deepEqual(sig(after.hard),sig(before.hard),"world objects or their stock changed");
  assert.deepEqual(after.water,before.water);
  const supported=[...after.hard.values()].filter(i=>
    ["house","residential","apartment","public-paving","road","junction"].includes(i.classId));
  let actualRoads=0,houses=0,park=0;
  for(const i of supported) {
    const road=i.classId==="road"||i.classId==="junction", house=["house","residential","apartment"].includes(i.classId);
    const parkStock=i.id.includes("park-spine")||i.id.includes("park-walk");
    if(road)actualRoads++;
    if(house)houses++;
    if(parkStock)park++;
    const rows=i.meshes.flatMap(m=>{
      const samples:XZ[]=[];
      for(let j=0;j+2<m.positions.length;j+=3){
        const x=Number(m.positions[j]),z=Number(m.positions[j+2]);
        if(Number(m.positions[j+1])>.13 || ((j/3)%5)!==0)continue;
        samples.push({x:i.at.x+x*Math.cos(i.yaw)+z*Math.sin(i.yaw),
          z:i.at.z+z*Math.cos(i.yaw)-x*Math.sin(i.yaw)});
      }
      return samples;
    });
    for(const p of rows)assert.equal(yAt(after.at,p),yAt(before.at,p),"base moved under "+i.id);
  }
  assert(actualRoads>=3 && houses>=3 && park>0,
    "This is a real generated park approach and housing block, not clearance in an empty test map");
}

describe("signed Russian neighbourhood-to-park shoulders",()=>{
  for(const [seed,mixed,minRise] of [[465,false,.60],[282,true,1]] as const)it(
    "restores seed "+seed+" without moving old supports",async()=>{
      const {map,district,green}=drawing(seed,mixed);
      const a=await survey(map,1,true),b=await survey(map,1,false,true);
      const d=difference(a,b);
      assert(d.size>=75&&[...d.values()].some(v=>v.y>=minRise));
      rigid(a,b);
      let rooted=0;
      for(const [id,i] of b.soft){
        const old=a.soft.get(id);
        if(!old||Math.hypot(i.at.x-old.at.x,i.at.z-old.at.z)>.001)continue;
        const y=yAt(b.at,i.at),prior=yAt(a.at,i.at),lift=i.at.y-old.at.y;
        if(y===undefined||prior===undefined||lift<.035)continue;
        assert(Math.abs(lift-(y-prior))<.025,"native greenery floats or sinks on the new shoulder");
        rooted++;
      }
      assert(rooted>=10);
      for(const [id,p] of d) {
        assert(signedPolygonDistance(p,district.points)<=-4.99);
        assert(signedPolygonDistance(p,green.points)>10);
        assert(p.y<3.8);
        for(const [x,z] of [[p.x-4,p.z],[p.x+4,p.z],[p.x,p.z-4],[p.x,p.z+4]] as const)
          assert(Math.abs(p.y-(d.get(key(x,z))?.y??0))<=.361);
        if(b.shared.has(id))assert(a.shared.has(id));
      }
      assert([...d.keys()].some(id=>b.shared.has(id)),"the raised band crosses an actual native owner seam");
      if(mixed){
        const far=await survey(drawing(seed,mixed,{reverse:true}).map,2);
        assert.deepEqual(far.at,b.at,"Far native grade or reversed editor insertion moved the terrain");
      }
      console.log("PARK_EDGE_RELIEF",JSON.stringify({seed,modified:d.size,
        crest:Math.max(...[...d.values()].map(p=>p.y)),rooted,rigid:b.hard.size,
        seams:[...d.keys()].filter(id=>b.shared.has(id)).length}));
    },120_000,
  );
  it("does not reinterpret off or an arbitrarily thin hand-painted flat strip",async()=>{
    const off=drawing(282,true,{off:true});
    assert.equal(difference(await survey(off.map,1,true),await survey(off.map,1)).size,0);
    const {map,veto}=drawing(465,false,{thin:true});
    const a=await survey(map,1,true),b=await survey(map,1);
    const d=difference(a,b);
    assert(d.size>100);
    for(const p of d.values())assert(signedPolygonDistance(p,veto.points)>Math.SQRT2*4);
    for(let t=0;t<=1;t+=.01){
      const a0=veto.points[0]!,a1=veto.points[3]!,b0=veto.points[1]!,b1=veto.points[2]!;
      const p=point((a0.x+b0.x)*(1-t)/2+(a1.x+b1.x)*t/2,(a0.z+b0.z)*(1-t)/2+(a1.z+b1.z)*t/2);
      assert.equal(yAt(b.at,p),yAt(a.at,p));
    }
  },120_000);
  it("never grades the pond, the active farm or their immediate buffers",async()=>{
    const {map,pond,meadow}=drawing(465,false,{pond:true,farm:true});
    const a=await survey(map,1,true),b=await survey(map,1);
    assert(a.water.size>0);assert.deepEqual(b.water,a.water);
    const d=difference(a,b);
    for(const p of d.values()){
      assert(signedPolygonDistance(p,pond.points)>50);
      assert(signedPolygonDistance(p,meadow.points)>4);
    }
  },120_000);
});


const eastTown:Area={
  id:"East-town",kind:"area",role:"city",context:{density:.20,urbanRelief:0,plantCover:.25},
  points:[point(746,-180),point(1136,-180),point(1136,219),point(746,219)],
};
const lake:Area={
  id:"East-park-pond",kind:"area",role:"lake",
  points:[point(856,-87),point(914,-74),point(919,-18),point(860,-9)],
};
const river:Feature={
  id:"East-river",kind:"line",role:"river",width:18,
  points:[point(1030,-215),point(988,-88),point(1004,32),point(975,185)],
};
const quota:Area={
  id:"East-open-bench-quota",kind:"area",role:"district",context:{density:.18},
  points:[point(805,66),point(854,66),point(854,110),point(805,110)],
  required:[{id:"Public-seat",classId:"bench",count:1}],
};
const farMarker:Feature={
  id:"East-park-seating",kind:"point",role:"object",at:point(914,47),yaw:.58,
  need:{classId:"bench"},
};
const nearbyMarker:Feature={
  id:"West-park-seating",kind:"point",role:"object",at:point(0,8),yaw:.67,
  need:{classId:"bench"},
};
const markerInPond:Feature={
  id:"East-unresolved-water-seat",kind:"point",role:"object",at:point(894,-45),need:{classId:"bench"},
};

function samplesOf(instances:readonly Instance[]){
  const out=new Map<string,Sample>();
  for(const i of instances)for(const m of i.meshes){
    if(m.part!=="terrain")continue;
    for(let j=0;j+2<m.positions.length;j+=3){
      const x=i.at.x+Number(m.positions[j]),z=i.at.z+Number(m.positions[j+2]),y=i.at.y+Number(m.positions[j+1]);
      // Use only real ground in the dry test band, not the combined
      // horizon mesh's skyline or an unrelated lake on the distant ring.
      if(x < -105 || x>53 || z < -43 || z>116)continue;
      out.set(key(x,z),{x,z,y});
    }
  }
  return out;
}
async function outerLand(generation:ReturnType<typeof openVectorGeneration>,apron:boolean){
  const job=apron?{page:point(4,0),lod:2 as const,apron:3 as const}
    :{page:point(0,0),lod:2 as const,horizon:true as const};
  const result=await generation.page(job);
  assert.deepEqual(result.issues,[]);
  const out=samplesOf(result.instances);
  assert(out.size>0,"A real survey projects this neighbourhood");
  return out;
}

describe("park relief with independent editor placements",()=>{
  it("keeps an unrelated town pin and an unresolved water pin from erasing the dry western rise",async()=>{
    const {map}=drawing(282,true);
    const western=await survey(map,1);
    const joined:VectorMap={...map,features:[...map.features,eastTown,lake,river,quota,farMarker,markerInPond]};
    const result=await survey(joined,1,false,true);
    assert.deepEqual(result.at,western.at,"a separate planned use changed the western ground");
    rigid(western,result);
    const scene=openVectorGeneration(joined);
    const room=await scene.page({page:point(7,0),lod:1});
    assert.deepEqual(room.issues,[]);
    const bench=room.instances.find(i=>i.source==="East-park-seating");
    assert(bench&&bench.classId==="bench");
    const quotaOwner=await scene.page({page:point(6,0),lod:1});
    assert.deepEqual(quotaOwner.issues,[]);
    assert.equal(quotaOwner.instances.filter(i=>i.source===quota.id&&i.classId==="bench").length,1);
    const pond=await scene.page({page:point(6,-1),lod:1});
    assert(pond.instances.some(i=>i.classId==="water"));
    assert(pond.issues.some(i=>i.source==="East-unresolved-water-seat"));
    assert(!pond.instances.some(i=>i.source==="East-unresolved-water-seat"));
    const channel=await scene.page({page:point(7,-1),lod:1});
    assert(channel.instances.some(i=>i.classId==="water"));
    console.log("PARK_WITH_REMOTE_REQUIRED",JSON.stringify({exactY:bench.at.y,rigid:result.hard.size,
      samples:result.at.size,waterBodies:[pond,channel].map(p=>p.instances.filter(i=>i.classId==="water").length)}));
  },120_000);
  it("leaves the local required stock and its exact physical bearing on the original grade",async()=>{
    const {map}=drawing(282,true);
    const local:VectorMap={...map,features:[...map.features,nearbyMarker,eastTown,lake,river,farMarker]};
    const a=await survey(local,1,true),b=await survey(local,1,false,true);
    rigid(a,b);
    const p=b.hard.get("pin:West-park-seating");
    assert(p&&p.classId==="bench");
    assert.equal(digest(p),digest(a.hard.get(p.id)));
    const xz=nearbyMarker.kind==="point"?nearbyMarker.at:point(0,8);
    const d=difference(a,b);
    assert([...d.values()].some(p=>p.y>.23),"only the local reserved corridor remains flat");
    assert.equal(yAt(a.at,xz),yAt(b.at,xz));
    for(const knot of d.values())assert(Math.hypot(knot.x-xz.x,knot.z-xz.z)>11,
      "a lifted native triangle intrudes into the bearing setback");
    console.log("PARK_WITH_LOCAL_REQUIRED",JSON.stringify({id:p.id,grade:yAt(b.at,xz),changed:d.size,
      peak:Math.max(...[...d.values()].map(p=>p.y))}));
  },120_000);
  it("uses the same sealed plan when the distant apron requests the western slope first",async()=>{
    // An apron intentionally uses a coarse lattice. Use the broad planted
    // band so an actual slope is present even in its smallest native cell.
    const {map}=drawing(465,false);
    const local:VectorMap={...map,features:[...map.features,eastTown,lake,river,quota,farMarker]};
    const scene=openVectorGeneration(local);
    const distant=await outerLand(scene,true);
    const afterHorizon=await outerLand(scene,false);
    const native=await scene.page({page:point(0,0),lod:2});
    assert.deepEqual(native.issues,[]);
    const none=openVectorGeneration(local,{inlandShoulder:false});
    const apronBase=await outerLand(none,true);
    const horizonBase=await outerLand(none,false);
    const foreground=samplesOf(native.instances);
    let apronLift=0,previewLift=0,agreement=0;
    for(const [id,p] of distant) {
      const before=apronBase.get(id),preview=afterHorizon.get(id);
      if(before&&p.y>before.y+.015)apronLift++;
      if(preview){
        assert.equal(p.y,preview.y,"an earlier far request chose a different signed ground");
        const closest=foreground.get(id);
        if(closest){
          assert.equal(p.y,closest.y,"foreground and distant tiers did not share physical support");
          if(before&&p.y>before.y+.015)agreement++;
        }
      }
    }
    for(const [k,v] of afterHorizon)if(v.y>(horizonBase.get(k)?.y??v.y)+.016)previewLift++;
    assert(apronLift>0&&previewLift>0&&agreement>0);
    console.log("PARK_SEALED_PLAN_LOD",JSON.stringify({apronLift,previewLift,agreement}));
  },120_000);
});
