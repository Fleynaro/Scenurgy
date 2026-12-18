import {describe,expect,it} from "vitest";
import {measure} from "../../apps/client/gallery/catalog";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEastResidentialHouses,drawEastResidentialGround,eastResidentialSource,eastResidentialOwners,eastResidentialMetrics,eastResidentialCards,eastResidentialBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/northeast-mulyanka-east-residential";
import {drawNortheastMulyankaOuter,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer";
const srf=(s:Survey)=>s.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);

describe("east Mulyanka mixed archive and observed block",()=>{
 it("keeps all complete source footprints, exact archived heights and true junctions",()=>{
  expect(eastResidentialCards).toHaveLength(11);
  expect(eastResidentialMetrics.groups).toBe(11);
  expect(eastResidentialMetrics.junctions).toBe(26);
  expect(eastResidentialMetrics.archiveOverlapM2).toBe(0);
  expect(eastResidentialMetrics.hiddenSeamM).toBeGreaterThan(9.5);
  expect(eastResidentialSource.building["105902519"].height).toBe(30);
  expect(eastResidentialSource.building["105882374"].height).toBe(48);
  for(const [id,q] of Object.entries(eastResidentialOwners)){
   const raw=eastResidentialSource.building[id as keyof typeof eastResidentialOwners];
   expect(Math.min(...raw.rings[0]!.map(p=>p[0]!))).toBeCloseTo(q.bounds[0]!,4);
   expect(Math.max(...q.roof.flat().map(p=>p[1]!))).toBeCloseTo(q.bounds[3]!,4);
  }
  expect(eastResidentialMetrics.roadM2).toBeGreaterThan(1600);
  expect(eastResidentialMetrics.walkM2).toBeGreaterThan(450);
  expect(eastResidentialMetrics.greenM2).toBeGreaterThan(4500);
 });
 it("keeps actually reviewed owners but not archive-only ones when the toggle is off",()=>{
  const visible=new Survey("near");expect(drawEastResidentialHouses(visible)).toBe(11);
  expect(srf(visible).some(t=>t.includes(".105902519.wall.0.36"))).toBe(false);
  expect(srf(visible).some(t=>t.includes(".105882374.wall.0.10"))).toBe(true);
  for(const m of visible.model({}).meshes)for(const r of m.surfaces??[])
   if(r.part.includes(".105882374.wall.0.10"))for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++)
    expect(m.positions[m.indices[i]!*3+1]!).toBeGreaterThanOrEqual(30);
  const observed=new Survey("near");expect(drawEastResidentialHouses(observed,undefined,false)).toBe(4);
  const tags=srf(observed);
  expect(tags.some(t=>t.includes(".105902519.")&&t.includes(".observed.schematicLoggia."))).toBe(true);
  expect(tags.some(t=>t.includes(".105882374.")&&t.includes(".observed.schematicLoggia."))).toBe(true);
  expect(tags.some(t=>t.includes(".3187303217."))).toBe(false);
  expect(tags.filter(t=>t.includes(".observed.observedEntrance."))).toHaveLength(2);
  expect(tags.some(t=>t.includes(".105878937.wall.0.12.observed.observedEntrance."))).toBe(true);
  expect(tags.some(t=>t.includes(".105878937.wall.0.4.observed."))).toBe(false);
 });
 it("projects the shown entrance at Kufonina 24 onto the correctly oriented measured facade",()=>{
  const facade=eastResidentialSource.facade["105878937"];
  expect(facade.entry.center).toEqual([1798.5488,1866.0088]);
  expect(facade.entry.edge).toBe(12);
  expect(facade.entry.approach).toBe("18465584");
  expect(eastResidentialSource.building["105878937"].height).toBe(30);
  expect(eastResidentialSource.building).not.toHaveProperty("105902967");
  const ring=eastResidentialSource.building["105878937"].rings[0]!;
  for(const [k,q] of Object.entries(facade.typedNormals)){
   const a=ring[+k]!,b=ring[+k+1]!;
   const toward=(q.camera[0]!-(a[0]!+b[0]!)*.5)*q.normal[0]!+(q.camera[1]!-(a[1]!+b[1]!)*.5)*q.normal[1]!;
   expect(toward).toBeGreaterThan(1.1);expect(toward).toBeCloseTo(q.cameraFrontM,3);
  }
  expect(facade.face).toContain(3);expect(facade.face).not.toContain(4);
 });
 it("lets the mapped arcade pass through Kufonina 18 under the unchanged upper volume",()=>{
  const facade=eastResidentialSource.facade["105884744"],arch=facade.portal;
  expect(facade.entry.center).toEqual([1905.1049,1726.1862]);
  expect(facade.entry.edge).toBe(26);
  expect(facade.entry.approach).toBe("6003117");
  expect(eastResidentialSource.building["105884744"].height).toBe(30);
  expect(eastResidentialSource.building["105859989"].height).toBe(6);
  expect(eastResidentialSource.building["1580074274"].height).toBe(3);
  expect(eastResidentialMetrics.arcadeAxisM).toBeGreaterThan(12.6);
  expect(eastResidentialMetrics.arcadeM2).toBeGreaterThan(42);
  expect(Object.keys(arch.opening)).toEqual(["3","31"]);
  const ring=eastResidentialSource.building["105884744"].rings[0]!;
  for(const [k,q] of Object.entries(facade.typedNormals)){
   const a=ring[+k]!,b=ring[+k+1]!;
   const toward=(q.camera[0]!-(a[0]!+b[0]!)*.5)*q.normal[0]!+(q.camera[1]!-(a[1]!+b[1]!)*.5)*q.normal[1]!;
   expect(toward).toBeGreaterThan(1.1);expect(toward).toBeCloseTo(q.cameraFrontM,3);
  }
  for(const mode of ["near","mid","far"] as const){
   const s=new Survey(mode);
   drawEastResidentialHouses(s);
   const tags=srf(s);
   expect(tags.some(t=>t.includes(".105884744.throughArcade.soffit"))).toBe(true);
   expect(tags.some(t=>t.includes(".105884744.throughArcade.reveal."))).toBe(true);
   for(const [i,open] of Object.entries(arch.opening)){
    const a=ring[+i]!,b=ring[+i+1]!,dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,L=Math.hypot(dx,dz);
    for(const m of s.model({}).meshes)for(const r of m.surfaces??[]){
     if(!r.part.includes(".105884744.wall.0."+i+".observed."))continue;
     for(let k=r.firstIndex;k<r.firstIndex+r.indexCount;k+=3){
      const ps=[0,1,2].map(j=>m.indices[k+j]!*3);
      const us=ps.map(j=>((m.positions[j]!-a[0]!)*dx+(m.positions[j+2]!-a[1]!)*dz)/L);
      const ys=ps.map(j=>m.positions[j+1]!);
      const overlap=Math.min(open.hiM,Math.max(...us))-Math.max(open.loM,Math.min(...us));
      const vertical=Math.min(arch.heightM,Math.max(...ys))-Math.max(0,Math.min(...ys));
      expect(overlap>2e-4&&vertical>2e-4).toBe(false);
     }
    }
   }
  }
 });
 it("streams both sides of the 96 m cell boundaries and decimates only detail",()=>{
  for(const [k,b] of Object.entries(eastResidentialBounds)){
   const outer=mulyankaOuterCellBounds[k]!;
   expect(outer[0]).toBeLessThanOrEqual(b[0]!);expect(outer[2]).toBeGreaterThanOrEqual(b[2]!);
   expect(outer[1]).toBeLessThanOrEqual(b[1]!);expect(outer[3]).toBeGreaterThanOrEqual(b[3]!);
   const s=new Survey("near");drawNortheastMulyankaOuter(s,k,false);
   expect(srf(s).some(t=>t.includes(".eastResidential."+k+".site"))).toBe(true);
  }
  const metrics=(["near","mid","far"] as const).map(lod=>{
   const s=new Survey(lod);drawEastResidentialGround(s);drawEastResidentialHouses(s);return measure(s.model({})).triangles;
  });
  expect(metrics[0]).toBeGreaterThan(metrics[1]!);
  expect(metrics[1]).toBeGreaterThan(metrics[2]!);
  expect(metrics[0]).toBeLessThan(22000);
  console.info("East Mulyanka first pass triangles by LOD",metrics);
 });
});
