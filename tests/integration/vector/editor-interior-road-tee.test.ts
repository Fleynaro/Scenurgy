import { expect, it } from "vitest";
import type { Area, Line, VectorMap, XZ } from "@scenurgy/generation-pack";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { rect, roadSection } from "./rural-road-audit";

const name="~auto:road-continuation:editor-outgoing:end";
function drawing(i: 0|1, on=true, obstacle=false, receivingWidth=11.4) {
  const [seed,region,angle,reach,latitude]=([[39,"russia",0,600,0],[36107,"american",.54,625,18]] as const)[i];
  const mm=(x:number)=>Math.round(x*1000)/1000||0;
  const rotate=(x:number,z:number):XZ=>({ x:mm(x*Math.cos(angle)-z*Math.sin(angle)),
      z:mm(x*Math.sin(angle)+z*Math.cos(angle)) });
  const out:Line={kind:"line",role:"road",id:"editor-outgoing",width:7.8,points:[rotate(-182,0),rotate(15,0)],
    ...(on&&{continuation:"end" as const})};
  const main:Line={kind:"line",role:"road",id:"editor-receiver",width:receivingWidth,
    points:[rotate(reach-(i?260:0),latitude-880),rotate(reach+(i?260:0),latitude+880)]};
  const area=(id:string,role:Area["role"],x:number,z:number,w:number,h:number):Area=>({
    id,kind:"area",role,points:rect(x,z,w,h).map(p=>rotate(p.x,p.z)),
  });
  const map:VectorMap={version:1,mode:"exterior",seed,context:{region,era:"modern",density:.46},features:[
    out,main,area("west-town","settlement",-201,-117,209,248),
    area("plain-approach","field",14,-210,reach-9,415),
    ...(obstacle?[area("preserve-water","lake",270,-780,80,1560)]:[]),
  ]};
  return {map,out,main};
}
for (const i of [0,1] as const)it("joins the interior of a real collector without moving either authored road, case "+i,async()=>{
  const {map,out,main}=drawing(i);
  const {prepared,issues}=prepareMap(map);
  expect(issues).toEqual([]);
  expect(prepared?.map.features.find(f=>f.id===out.id)).toEqual(out);
  expect(prepared?.map.features.find(f=>f.id===main.id)).toEqual(main);
  const tail=prepared?.map.features.find((f):f is Line=>f.kind==="line"&&f.id===name);
  expect(tail?.points.at(0)).toEqual(out.points.at(-1));
  const end=tail!.points.at(-1)!,[a,b]=main.points,dx=b!.x-a!.x,dz=b!.z-a!.z,len=Math.hypot(dx,dz);
  expect(Math.abs((end.x-a!.x)*dz-(end.z-a!.z)*dx)/len).toBeLessThan(.000002);
  expect(Math.hypot(end.x-a!.x,end.z-a!.z)).toBeGreaterThan(80);
  expect(Math.hypot(end.x-b!.x,end.z-b!.z)).toBeGreaterThan(80);
  const audited=await roadSection(map,tail!);
  expect(audited.owners).toBeGreaterThanOrEqual(5);
  expect(audited.samples).toBeGreaterThanOrEqual(48);
  const at=JSON.stringify(["streets","hub",Math.round(end.x*1e6)+":"+Math.round(end.z*1e6)]);
  expect(audited.instances.find(p=>p.id===at)?.params?.exits).toBe(3);
},45_000);

it("preserves closed streets, a broad lake, and intentional narrow receivers",()=>{
  for(const args of [[0,false,false],[0,true,true],[1,true,false,6]] as const){
    const [i,on,obstacle,width]=args;
    const {map}=drawing(i,on,obstacle,width);
    const { prepared,issues }=prepareMap(map);
    expect(issues).toEqual([]);
    expect(prepared?.map.features.some(f=>f.id===name)).toBe(false);
  }
});
