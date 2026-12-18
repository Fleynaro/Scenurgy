import {sadovyyPlants,sadovyyVerge} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/sadovyy-verge";
import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSouthCentralStreets,southCentralStreetCell,southCentralStreetSources} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/sadovyy-mouth";
import d from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/sadovyy-mouth.json";
import tile from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
describe("Sadovyy Lane | independent surveyed street draft",()=>{
 it("ties the road, property-free footway and both lawn corners to their real native IDs",()=>{
  expect(d.matchedLabel.id).toBe("3007608");expect(southCentralStreetCell).toBe("x0-z-4");
  const f=(id:string)=>tile.streets.find(s=>s.id===id)!;
  expect(f(southCentralStreetSources.lane).lines![0]!.map(p=>p.map(x=>x/100))).toEqual(d.laneCenterline);
  expect(f(d.footway).kind).toBe("walk");
  [d.west,d.east].forEach((side,i)=>{const ring=f(d.vergeSources[i]!).polys![0]!.rings[0]!.map(p=>p.map(x=>x/100));for(const p of side)expect(ring).toContainEqual(p);});
 });
 it("fills only missing asphalt beside the branch, keeping its centre and the walkway open",()=>{
  const area=d.shoulders.reduce((m,t)=>{const [a,b,c]=t as [number[],number[],number[]];return m+Math.abs((b[0]!-a[0]!)*(c[1]!-a[1]!)-(b[1]!-a[1]!)*(c[0]!-a[0]!))/2;},0);
  expect(area).toBeCloseTo(d.pavedGapAreaM2,1);expect(area).toBeGreaterThan(10);expect(area).toBeLessThan(20);
  const x=74.61,z=-355.08;
  const pointLine=(a:number,b:number)=>Math.abs((66.04-x)*(z-b)-(x-a)*(-481.19-z))/Math.hypot(66.04-x,-481.19-z);
  for(const tri of d.shoulders){const a=tri.reduce((n,p)=>n+p[0]!,0)/3,b=tri.reduce((n,p)=>n+p[1]!,0)/3;expect(pointLine(a,b)).toBeGreaterThan(3.24);}
  const s=new Survey("near");drawSouthCentralStreets(s);const meshes=s.model().meshes;
  expect(meshes.every(m=>Array.from(m.positions).every(Number.isFinite))).toBe(true);
  const apron=meshes.find(m=>m.surfaces?.some(r=>r.part.endsWith(".wear")))!;
  // Same real-city paving palette as the existing archive road (RGB within 1/255), same stock strength.
  expect(apron.stockStrength).toBe(.37);const base=[.423,.416,.398];expect(apron.color.every((ch,i)=>Math.abs(ch-base[i]!)<.004)).toBe(true);
  expect(meshes.flatMap(m=>m.surfaces??[]).some(a=>a.part.includes("parking")||a.part.includes("paint"))).toBe(false);
  expect(Math.hypot(d.east.at(-1)![0]!-d.west.at(-1)![0]!,d.east.at(-1)![1]!-d.west.at(-1)![1]!)).toBeGreaterThan(7.5);
 });

 it("maps both independently sighted public plant bases inside the recorded verge and outside the through road",()=>{
  const ring=tile.streets.find(f=>f.id===sadovyyVerge.lawnSource)!.polys![0]!.rings[0]!;
  const inside=(x:number,z:number)=>{let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i]!,b=ring[j]!;if((a[1]!>z)!==(b[1]!>z)&&x<(b[0]!-a[0]!)*(z-a[1]!)/(b[1]!-a[1]!)+a[0]!)hit=!hit;}return hit;};
  for(const p of sadovyyPlants)expect(inside(p.at[0]*100,p.at[1]*100)).toBe(true);
  expect(sadovyyPlants[0]!.height).toBeGreaterThan(2*sadovyyPlants[1]!.height);
  expect(sadovyyVerge.crossChecks).toHaveLength(2);expect(sadovyyVerge.lens.pixels).toHaveLength(2);
 });});
