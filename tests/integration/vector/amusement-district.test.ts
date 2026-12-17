import { strict as check } from "node:assert";
import { it } from "vitest";
import { openVectorGeneration, type Area, type Instance, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { optionalAmusement } from "../../../asset-packs/generation/urban/amusement/siting";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";

const page={x:0,z:0};
const programmes=[
  {region:"russia",seed:1103,yaw:0,width:12,origin:{x:57,z:158},reach:44,depth:67,offOwner:true},
  {region:"american",seed:1706,yaw:Math.PI/2,width:14,origin:{x:102,z:59},reach:50,depth:70,offOwner:false},
] as const;
type Programme=typeof programmes[number];
const publicRoad=(i:Instance)=>i.source==="park-frontage" && i.classId==="road";
const fair=(i:Instance)=>i.source==="district-fair";

function drawing(p:Programme,choice:"fair"|"empty"|"working"|"double"|"forest") {
  const {region,yaw,width,origin,reach,depth}=p;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const w=(x:number,z:number):XZ=>({x:origin.x+x*c+z*s,z:origin.z-x*s+z*c});
  const bank=-width/2;
  const district:Area={ id:"district-fair",kind:"area",role:"district",
    context:{region,landUse:"mixed",density:0},
    points:[w(-reach,bank-depth),w(reach,bank-depth),w(reach,bank+.2),w(-reach,bank+.2)],
    ...(choice!=="empty" && {required:[{id:"ride",classId:"amusement-court",count:choice==="double"?2:1,params:{familyPlay:true}}]}),
  };
  const working:Area={ id:"working-belt",kind:"area",role:"context",priority:3,context:{landUse:"service"},
    points:[w(-reach,bank-4.1),w(reach,bank-4.1),w(reach,bank-1.6),w(-reach,bank-1.6)]};
  const forest:Area={ id:"existing-forest",kind:"area",role:"forest",
    points:[w(-reach,bank-42),w(reach,bank-42),w(reach,bank-8),w(-reach,bank-8)]};
  const town:Area={id:"town",kind:"area",role:"settlement",points:[{x:-143,z:-149},{x:295,z:-149},{x:295,z:306},{x:-143,z:306}]};
  const map:VectorMap={version:1, mode:"exterior",seed:p.seed,
    context:{region,era:"modern",landUse:"mixed",urbanDetail:.72,density:.38,walkLeftDemand:1,walkRightDemand:1},
    features:[town,district,{kind:"line",role:"road",id:"park-frontage",width,points:[w(-58,0),w(64,0)]},
      ...(choice==="working"?[working]:choice==="forest"?[forest]:[])]};
  return {map,bank};
}

for (const p of programmes) it("fits one surveyed district court to native pedestrian lips in " + p.region,async()=>{
  const {map}=drawing(p,"fair");
  const actual=openVectorGeneration(map),old=openVectorGeneration(drawing(p,"empty").map);
  const neighbour={x:0,z:1};
  const anchors:unknown[]=[];
  for(const lod of [2,1,0] as const){
    const receiving=p.offOwner?await actual.page({page:neighbour,lod}):undefined;
    const owner=await actual.page({page,lod});
    const stock=owner.instances.filter(fair);
    check.deepEqual(owner.issues,[],JSON.stringify(owner.issues));
    const gate=stock.find(i=>i.params?.amusementApproach===true);
    const ride=stock.find(i=>i.classId==="observation-wheel");
    const walk=stock.find(i=>i.id.startsWith("court:walk:"));
    check.ok(gate&&ride&&walk);
    check.equal(ride.context?.region,p.region);
    check.ok(stock.some(i=>i.classId===(p.region==="russia"?"play-slide":"climbing-frame")));
    check.equal(stock.filter(i=>i.classId==="observation-wheel").length,1);
    check.equal(gate.params?.width,2.2);
    const host=p.offOwner?receiving:owner;
    check.ok(host);
    check.deepEqual(host.issues,[]);
    if(receiving){
      check.ok(receiving.dependencies.some(a=>a.x===page.x&&a.z===page.z));
      check.ok(!receiving.instances.some(fair));
    }
    const original=await old.page({page:p.offOwner?neighbour:page,lod});
    check.ok(!original.instances.some(fair));
    check.ok(host.instances.some(publicRoad));
    check.equal(host.instances.find(publicRoad)?.context?.region,p.region);
    check.deepEqual(host.instances.filter(publicRoad),original.instances.filter(publicRoad));
    const support=new SurfaceGrid({min:{x:0,z:0},max:{x:256,z:256}});
    for(const i of [walk,gate,...host.instances.filter(publicRoad)])
      for(const m of i.meshes)Array.from(support.add(i,m));
    const half=Number(gate.params.depth)/2;
    const C=Math.cos(gate.yaw),S=Math.sin(gate.yaw);
    for(const x of [-.9,-.45,0,.45,.9]){
      let h:number|undefined;
      const steps=180;
      for(let j=0;j<=steps;j++){
        // Certify the new slope and its contacts, including 17 cm
        // into the old rim. The old slab's internal tile bedding is a
        // different contact and must keep its original 9 mm profile.
        const z=(-half-.17)+(2*half+.44)*j/steps;
        const level=support.sample(gate.at.x+x*C+z*S,gate.at.z-x*S+z*C);
        check.ok(level?.kind==="walk",JSON.stringify({seed:p.seed,lod,x,z,level}));
        if(h!==undefined)check.ok(Math.abs(level.y-h)<.0045,JSON.stringify({seed:p.seed,lod,x,z,level,h}));
        h=level.y;
      }
      for(const depth of [.26,.33,.56]){
        const z=-half-depth;
        const oldStone=support.sample(gate.at.x+x*C+z*S,gate.at.z-x*S+z*C);
        check.ok(oldStone?.kind==="walk"&&Math.abs(oldStone.y-walk.at.y-.05)<.010,
          JSON.stringify({seed:p.seed,lod,x,z,oldStone}));
      }
    }
    anchors.push([ride.at,gate.at,walk.at,gate.yaw,stock.length]);
    console.log("NATIVE_DISTRICT_FAIR",JSON.stringify({seed:p.seed,lod,ride:ride.at,gate:gate.at,
      frontage:host.instances.find(publicRoad)?.context?.region,stock:stock.length}));
  }
  check.deepEqual(anchors[0],anchors[1]);check.deepEqual(anchors[0],anchors[2]);
},60_000);

it("does not place a partial court across a working belt or forest, or produce repeated named stock",async()=>{
  const p=programmes[1];
  for (const blocked of ["working","double","forest"] as const) {
    const {map}=drawing(p,blocked);
    const result=await openVectorGeneration(map).page({page,lod:2});
    check.ok(!result.instances.some(fair));
    check.ok(result.issues.some(e=>e.source==="district-fair"),JSON.stringify(result.issues));
    check.ok(result.instances.some(publicRoad));
  }
},25_000);

function automaticDrawing(p: Programme, choice: "open" | "suppressed" | "forest" | "working") {
  const { map } = drawing(p, choice === "open" || choice === "suppressed" ? "empty" : choice);
  return {
    ...map,
    features: map.features.map(f => {
      if (f.kind !== "area" || f.id !== "district-fair") return f;
      const { required: _, ...district } = f;
      return { ...district, context: { ...district.context, density: choice === "suppressed" ? 0 : .46 } };
    }),
  };
}

for (const p of programmes) it("can offer one complete native optional park in " + p.region, async () => {
  const base = automaticDrawing(p,"open");
  const candidate = Array.from({length: 12}, (_, i) => ({...base,seed:base.seed+i})).find(map => {
    const prepared = prepareMap(map).prepared;
    return prepared && optionalAmusement(prepared).length===1;
  });
  // Choose only an admitted lottery seed; the geometry is not searched or
  // otherwise used to pick the winner. The real route still has to fit.
  check.ok(candidate);
  const a = openVectorGeneration(candidate);
  const road = p.offOwner ? await a.page({page:{x:0,z:1},lod:1}) : undefined;
  const owner = await a.page({page,lod:1});
  const stock = owner.instances.filter(fair);
  const gate = stock.find(i => i.params?.amusementApproach===true);
  const wheel = stock.find(i => i.classId==="observation-wheel");
  const carousel = stock.find(i => i.classId==="carousel");
  check.ok(gate && wheel && carousel,JSON.stringify({seed:candidate.seed,issues:owner.issues,stock:stock.map(i=>i.classId)}));
  check.equal(wheel.context?.region,p.region);
  check.equal((road??owner).instances.find(publicRoad)?.context?.region,p.region);
  check.equal(stock.filter(i=>i.classId==="observation-wheel").length,1);
  check.equal(owner.issues.some(e=>e.source==="district-fair"),false);
  for (const choice of ["suppressed","forest","working"] as const) {
    const silent = await openVectorGeneration({...automaticDrawing(p,choice),seed:candidate.seed}).page({page,lod:2});
    check.ok(!silent.instances.some(fair),choice);
    check.ok(!silent.issues.some(e=>e.source==="district-fair"),JSON.stringify(silent.issues));
  }
  console.log("OPTIONAL_DISTRICT_FAIR",JSON.stringify({seed:candidate.seed,region:p.region,at:wheel.at,gate:gate.at,stock:stock.length}));
}, 70000);
