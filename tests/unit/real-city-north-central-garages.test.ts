import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawCentralSlobodskaya,centralSlobodskayaHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya";
import {drawNorthGarageApron,northCentralGarageApronSource,placeNorthCentralGarage} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/north-central-garages";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/source.json";
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(r=>r.part)??[]);
describe("North Centralnaya adjacent garage fronts",()=>{
 it("roundtrips source ownership and separate observed garage leaf detailing",()=>{
  for(const id of ["4155243146","4155243176"] as const){
   const source=new Survey("near"),now=new Survey("near"),far=new Survey("far"),h=houses[id];
   const archive=h.place(source,"archive");
   expect(archive.maxHeightM).toBe(3);
   expect(placeNorthCentralGarage(now,id,h)?.sourceVolumes).toBe(archive.sourceVolumes);
   placeNorthCentralGarage(far,id,h);
   expect(parts(now).some(p=>p.includes("centralNorthGarage."+id))).toBe(true);
   expect(parts(now).some(p=>p.includes("visibleWideLeaf"))).toBe(id==="4155243176");
   expect(parts(now).some(p=>p.includes("closedDarkGarageLeaf"))).toBe(id==="4155243146");
   expect(parts(far).every(p=>!p.includes("yellowMasonrySupport"))).toBe(true);
   expect(parts(source).every(p=>!p.includes("centralNorthGarage"))).toBe(true);
  }
  expect(drawCentralSlobodskaya(new Survey("near"))).toEqual(drawCentralSlobodskaya(new Survey("near"),undefined,false,true,false));
 });
 it("ends the visible apron at 3495707 without placing any mesh across the roadway",()=>{
  const a=new Survey("near"),n=drawNorthGarageApron(a).apronTriangles;
  expect(n).toBeGreaterThan(1);
  expect(Object.keys(northCentralGarageApronSource.cells).map(c=>drawNorthGarageApron(new Survey("near"),c).apronTriangles).reduce((a,b)=>a+b,0)).toBe(n);
  expect(drawNorthGarageApron(new Survey("far"),undefined,true)).toEqual({apronTriangles:0});
  expect(northCentralGarageApronSource.road).toBe("3495707");
  const roads=Object.values(source.triangles).flat();
  for(const m of a.model().meshes)for(let i=0;i<m.positions.length;i+=3){
   const x=m.positions[i]!*1000,z=m.positions[i+2]!*1000;
   expect(roads.some(t=>{
    const d=t.map((v,j)=>{const b=t[(j+1)%3]!,dx=b[0]!-v[0]!,dz=b[1]!-v[1]!;return (dx*(z-v[1]!)-dz*(x-v[0]!))/Math.hypot(dx,dz);});
    return d.every(n=>n>1.3)||d.every(n=>n< -1.3);
   })).toBe(false);
  }
 });
});
