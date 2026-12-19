import { expect, it } from "vitest";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import type { Area, Context, Line, VectorMap, XZ } from "@scenurgy/generation-pack";
import { validateMap } from "@scenurgy/generation-pack/authoring";
import { rect,roadSection } from "./rural-road-audit";

function sketch(seed:number,region:NonNullable<Context["region"]>,
  era:NonNullable<Context["era"]>,angle:number,on=true,lake=false) {
  const mm=(n:number)=>Math.round(n*1000)/1000||0;
  const rotate=(p:XZ)=>({x:mm(p.x*Math.cos(angle)-p.z*Math.sin(angle)),z:mm(p.x*Math.sin(angle)+p.z*Math.cos(angle))});
  const land=(id:string, role:Area["role"], points:readonly XZ[]):Area => ({kind:"area",id,role,points:points.map(rotate)});
  const outgoing:Line={kind:"line",role:"road",id:"Outgoing",width:7.8,
    points:[rotate({x:-182,z:0}),rotate({x:15,z:0})],...(on&&{continuation:"end" as const})};
  const receiving:Line={kind:"line",role:"road",id:"Receiving",width:7.8,
    points:[rotate({x:640,z:0}),rotate({x:842,z:0})]};
  const map:VectorMap={seed,version:1,mode:"exterior",context:{era,region,density:.46},
    features:[outgoing,receiving,land("West-town","settlement",rect(-200,-103,210,208)),
      land("East-town","settlement",rect(596,-96,320,224)),
      land("Working-meadow","field",rect(34,-149,535,305)),
      ...(lake?[land("Broad-lake","lake",rect(230,-350,170,700))]:[])]};
  return {map,outgoing,receiving};
}

it.each([[39,"russia","modern",0],[36107,"american","modern",.54],[30691,"russia","medieval",-.41]] as const)
("continues a selected road to a real receiving street, seed %i", async (seed,region,era,angle) => {
  const { map,outgoing,receiving }=sketch(seed,region,era,angle);
  const { prepared,issues }=prepareMap(map);
  expect(issues).toEqual([]);
  expect(prepared?.map.features.find(f=>f.id===outgoing.id)).toEqual(outgoing);
  const added=prepared?.map.features.filter((i):i is Line=>i.kind==="line"&&i.id.startsWith("~auto:road-continuation:"));
  expect(added).toHaveLength(1);
  const route=added![0]!;
  expect(route.points[0]).toEqual(outgoing.points.at(-1));
  expect(route.points.at(-1)).toEqual(receiving.points[0]);
  const actual=await roadSection(map,route);
  expect(actual.owners).toBeGreaterThanOrEqual(5);
  expect(actual.samples).toBeGreaterThanOrEqual(56);
  expect(actual.modes).toContain(region+":"+era);
  if(era==="medieval"){
    expect(actual.instances.filter(i=>i.id.includes(route.id)).every(i=>
      !i.meshes.some(m=>m.part.includes("stripe")||m.material==="electric"))).toBe(true);
  }
},35_000);

it("keeps a non-selected road literal and refuses a broad water obstacle",()=>{
  for(const [on,lake] of [[false,false],[true,true]] as const){
    const { map,outgoing }=sketch(39,"russia","modern",0,on,lake);
    const { prepared,issues }=prepareMap(map);
    expect(issues).toEqual([]);
    expect(prepared?.map.features.find(f=>f.id===outgoing.id)).toEqual(outgoing);
    expect(prepared?.map.features.some(f=>f.id.startsWith("~auto:road-continuation:"))).toBe(false);
  }
});

it("budgets continued roads independently from rivers and does not accept tram continuation",()=>{
  const stroke=(i:number,role:Line["role"]="road",continuation:Line["continuation"]="both"):Line =>
    ({kind:"line",role,id:"a"+i,width:12,continuation,points:[{x:0,z:i*31},{x:100,z:i*31}]});
  const base:VectorMap={version:1,mode:"exterior",seed:19,features:[]};
  expect(validateMap({...base,features:Array.from({length:24},(_,i)=>stroke(i))}).issues).toEqual([]);
  expect(validateMap({...base,features:Array.from({length:25},(_,i)=>stroke(i))}).issues[0]?.code).toBe("budget");
  expect(validateMap({...base,features:[stroke(0,"river"),stroke(1,"road")]}).issues).toEqual([]);
  expect(validateMap({...base,features:[stroke(0,"tram")]}).issues[0]?.code).toBe("unsupported");
});
