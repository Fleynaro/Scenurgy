import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawCentralSlobodskaya,centralSlobodskayaHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya";
import {drawGardenEntryApron,gardenEntryApronSource,gardenEntryEvidence,placeGardenEntryFacade} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/garden-entry-front";
import loop from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-garden-walk/layout.json";
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(r=>r.part)??[]);
describe("Garden entry at Centralnaya",()=>{
 it("changes only photographed public facades of the two independently owned volumes",()=>{
  for(const id of ["2048243170","2048243420"] as const){
   const h=houses[id],b=new Survey("near"),a=new Survey("near"),f=new Survey("far");
   const before=h.place(b,"archive");
   expect(placeGardenEntryFacade(a,id,h)?.sourceVolumes).toBe(before.sourceVolumes);
   placeGardenEntryFacade(f,id,h);
   expect(before.maxHeightM).toBe(3);
   expect(gardenEntryEvidence.fronts[id]).toHaveLength(4);
   const p=parts(a);
   expect(p.some(x=>x.startsWith("gardenEntry."+id+".observedNarrowWindow"))).toBe(true);
   expect(p.some(x=>x.startsWith("rough"+id+".p0.d0.r0.w1."))).toBe(true);
   expect(p.some(x=>x.endsWith(".roofSouth"))).toBe(id==="2048243170");
   expect(p.includes("rough"+id+".p0.d0.cap")).toBe(id==="2048243420");
   expect(parts(f).some(x=>x.includes("observedHorizontalSidingJoint"))).toBe(false);
  }
 });
 it("joins the visible asphalt apron without replacing the new garden footway",()=>{
  const s=new Survey("near"),out=new Survey("near"),nav=new Survey("near"),raw=new Survey("near");
  const cell=gardenEntryApronSource.cell;
  expect(drawGardenEntryApron(s,cell).apronTriangles).toBeGreaterThan(3);
  expect(parts(s).filter(p=>p.endsWith(".trunk"))).toHaveLength(2);
  expect(drawGardenEntryApron(out,"x5-z-1").apronTriangles).toBe(0);
  expect(drawGardenEntryApron(out,cell,true).apronTriangles).toBe(0);
  expect(drawCentralSlobodskaya(nav,cell)).toEqual(drawCentralSlobodskaya(raw,cell,false,true,false));
  expect(parts(raw).some(x=>x.startsWith("gardenEntry."))).toBe(false);
  const pathways=Object.values(loop.cells).flatMap(c=>("walk" in c?c.walk??[]:[]));
  for(const t of gardenEntryApronSource.triangles){
   const x=t.reduce((n,p)=>n+p[0]!,0)/3,z=t.reduce((n,p)=>n+p[1]!,0)/3;
   expect(pathways.some(a=>{
    const d=a.map((p,j)=>{const b=a[(j+1)%3]!,dx=b[0]!-p[0]!,dz=b[1]!-p[1]!;return (dx*(z-p[1]!)-dz*(x-p[0]!))/Math.hypot(dx,dz);});
    return d.every(n=>n>1.3)||d.every(n=>n< -1.3);
   })).toBe(false);
  }
 });
});
