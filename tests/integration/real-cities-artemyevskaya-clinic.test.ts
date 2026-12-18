import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {artemyevskayaClinic as clinic,artemyevskayaClinicEvidence,artemyevskayaClinicStreetEvidence,artemyevskayaClinicSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/artemyevskaya-clinic";
import {artemyevskayaPublicCellBounds,drawArtemyevskayaPublicShell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/artemyevskaya-public-shell";

const triangles=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("Artemyevskaya number 8 archive exterior",()=>{
 it("keeps all four measured volumes and maintains a single streaming owner",()=>{
  expect(clinic.cell).toBe("x10-z8");
  expect(source.labels).toEqual(["8"]);
  expect(source.parts.map(p=>p.heightM)).toEqual([3,6,10,3]);
  expect(source.parts.map(p=>p.fragments[0]!.index)).toEqual([1265,1270,1271,1272]);
  expect(clinic.bounds.map(x=>+x.toFixed(5))).toEqual([988.07563,796.46924,1051.26119,847.61103]);
  expect(artemyevskayaPublicCellBounds[clinic.cell]).toEqual(clinic.bounds);
  const own=new Survey("near"),neighbor=new Survey("near"),all=new Survey("near");
  expect(drawArtemyevskayaPublicShell(own,clinic.cell,true)?.sourceGroup).toBe(source.id);
  expect(drawArtemyevskayaPublicShell(neighbor,"x9-z8",true)).toBeUndefined();
  expect(neighbor.model().meshes).toHaveLength(0);
  drawArtemyevskayaPublicShell(all,undefined,true);
  expect(triangles(all)).toBeGreaterThan(triangles(own));
 });
 it("keeps the original XZ footprint and four observed wall sections, with cheaper Mid/Far",()=>{
  const surveys=["near","mid","far"].map(lod=>new Survey(lod as "near"|"mid"|"far"));
  expect(Object.keys(artemyevskayaClinicEvidence)).toHaveLength(3);
  expect(artemyevskayaClinicStreetEvidence.walls.sort()).toEqual(["5650943597.1","5650943597.16","5650943597.3"]);
  expect(artemyevskayaClinicStreetEvidence.dates).toHaveLength(2);
  const a=surveys.map(s=>clinic.place(s,clinic.cell)!);
  const box=(s:Survey)=>{
   const vertices=s.model().meshes.flatMap(m=>Array.from(m.positions));
   return [0,1,2].flatMap(k=>{const p=vertices.filter((_,i)=>i%3===k);return [Math.min(...p),Math.max(...p)];});
  };
  const arc=new Survey("near");clinic.place(arc,clinic.cell,false);
  for(const [i,s] of surveys.entries()){
   expect(a[i]!.archiveEntrances).toBe(0);
   expect(a[i]!.paintedWalls).toBe(4);expect(a[i]!.panes).toBe(56);
   expect(box(s)).toEqual(box(arc));
   expect(s.model().meshes.some(m=>m.material==="real-cities:honey")).toBe(true);
   const nearby=s.model().meshes.flatMap(m=>m.surfaces??[]);
   expect(nearby.some(q=>q.part.includes("door")||q.part.includes("entrance"))).toBe(false);
  }
  expect(triangles(surveys[0]!)).toBeLessThan(1400);
  expect(triangles(surveys[1]!)).toBeLessThan(triangles(surveys[0]!));
  expect(triangles(surveys[2]!)).toBeLessThan(triangles(surveys[1]!));
  expect(a[0]!.sourceWalls).toBe(53);
  expect(clipRecords(surveys[0]!).some(k=>k.startsWith("kondratovo.6280009180.p6799068514.w3.1."))).toBe(false);
 });
});
function clipRecords(s:Survey){return s.model().meshes.flatMap(m=>(m.surfaces??[]).map(q=>q.part));}
