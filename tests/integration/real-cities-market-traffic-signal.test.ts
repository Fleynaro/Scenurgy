import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {publicMarketCrossing as marker,drawPublicMarketCrossing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/public-market-signal";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import payload from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x3-z-2.json";
import {detailedCrossingAxes} from "../../asset-packs/real-cities/perm/kondratovo/chunks/reviewed-crossing-owners";
describe("Photo-checked public market signal: one fixture, not each map control point",()=>{
 it("fits the ordinary 2025 roadside pole in four independent archive stations without putting it on the regulator icon",()=>{
  const rad=Math.PI/180,f=392/Math.tan(27.5*rad),offsets:number[]=[];
  for(const p of marker.witnesses){
   const [x,y]=p.pixel,u=(x+.5-392)/f,t=(240-y-.5)/f,b=p.yaw*rad+Math.atan2(u,Math.cos(3*rad)-t*Math.sin(3*rad));
   const e=marker.pole.east-p.en[0],n=marker.pole.north-p.en[1];expect(e*Math.sin(b)+n*Math.cos(b)).toBeGreaterThan(4);
   offsets.push(Math.abs(e*Math.cos(b)-n*Math.sin(b)));
  }
  expect(Math.max(...offsets)).toBeLessThan(.60);
  expect(Math.hypot(marker.pole.east-349.65,marker.pole.north-(-140.72))).toBeGreaterThan(18);
  expect(detailedCrossingAxes.has(marker.sourceAxis)).toBe(true);
 });
 it("builds the same stable geometry from its own actual cell and full dataset, never from a label alone",()=>{
  const a=new Survey("near"),b=new Survey("near"),tiles=payload.tiles as unknown as AreaTile[];
  expect(drawPublicMarketCrossing(a,areaTiles)).toBe(1);expect(drawPublicMarketCrossing(b,tiles,marker.gameCell)).toBe(1);
  expect(b.model().meshes).toEqual(a.model().meshes);expect(drawPublicMarketCrossing(new Survey("near"),areaTiles,"x3-z-1")).toBe(0);
  expect(drawPublicMarketCrossing(new Survey("near"),areaTiles.map(t=>({...t,streets:t.streets.filter(f=>f.id!==marker.sourceAxis)})))).toBe(0);
 });
 it("keeps the 3+2 separate optics and overhead crossing graphic through all LODs, reduces the hood detail, and never adds control logic or vehicles",()=>{
  const triangles:number[]=[];
  for(const lod of ["near","mid","far"] as const){const s=new Survey(lod);drawPublicMarketCrossing(s,areaTiles);const m=s.model();
   const ranges=m.meshes.flatMap(q=>q.surfaces??[]),names=new Set(ranges.map(r=>r.part));
   expect([...names].filter(k=>k.endsWith(".lens"))).toHaveLength(5);expect([...names].filter(k=>k.startsWith("kama.cross9103586.stripe."))).toHaveLength(15);
   expect([...names].filter(k=>k.endsWith(".mast"))).toHaveLength(1);expect([...names].some(k=>/wheel|passenger|person|controller/i.test(k))).toBe(false);
   expect(m.meshes.find(q=>q.material==="real-cities:signalLampGreen")?.stock).toBe("glass");
   expect(m.meshes.find(q=>q.material==="real-cities:signalLampRed")?.stock).toBe("glass");
   triangles.push(m.meshes.reduce((n,q)=>n+q.indices.length/3,0));
  }
  expect(triangles[0]!).toBeGreaterThan(triangles[1]!);expect(triangles[1]!).toBeGreaterThan(triangles[2]!);
 });
});
