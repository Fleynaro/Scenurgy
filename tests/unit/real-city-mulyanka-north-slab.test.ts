import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceEnvelope,modelReceipts,mulyankaOuterCellBounds,ownerCell} from
 "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/geometry";
import {mulyankaNorthSlab as n,mulyankaNorthSlabRelief as relief} from
 "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/observed-mulyanka-north-slab";
const render=(lod:"near"|"mid"|"far",budget=lod)=>{
 const s=new Survey(lod,budget);
 expect(drawSourceEnvelope(s,n.owner,"baseGray",ownerCell(n.owner))).toBe(true);
 return s.model().meshes;
};
const surfaces=(meshes:ReturnType<typeof render>)=>meshes.flatMap(m=>m.surfaces??[]);
describe("Mulyanka slab: independently documented northeastern courtyard plane",()=>{
 it("binds only the witnessed opposite edge and keeps the southwest documented recipe",()=>{
  const keys=surfaces(render("near")).map(p=>p.part);
  const updated=keys.filter(k=>k.includes(".northSlab."));
  expect(updated.length).toBeGreaterThan(500);
  expect(updated.every(k=>k.startsWith("kondratovo.mulyanka.3786332310.3445054515.facade.3."))).toBe(true);
  expect(keys.some(k=>k.includes(".3445054515.facade.1.oliveFront."))).toBe(true);
  expect(keys.some(k=>k.endsWith("entry.1776261.overhang"))).toBe(true);
  expect(keys.some(k=>k.endsWith("entry.1776260.overhang"))).toBe(true);
  expect(updated.every(k=>!k.match(/ramp|door|entrance/i))).toBe(true);
 });
 it("adds volume only on the witnessed loggia without resizing any archive roof or the cell",()=>{
  const p=modelReceipts[n.owner].find(p=>p.src.partId===n.part)!;
  const [a,b]=[p.rings[0]![n.edge]!,p.rings[0]![0]!];
  const dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,L=Math.hypot(dx,dz),nx=-dz/L,nz=dx/L;
  let min=0,maxY=0,protrusion=0;
  const cell=mulyankaOuterCellBounds[ownerCell(n.owner)]!;
  const meshes=render("near");
  for(const m of meshes)for(const s of m.surfaces??[])if(s.part.includes(".northSlab.")){
   for(let i=s.firstIndex;i<s.firstIndex+s.indexCount;i++){
    const [x,y,z]=m.positions.slice(m.indices[i]!*3,m.indices[i]!*3+3);
    const dist=(x!-a[0]!)*nx+(z!-a[1]!)*nz,u=((x!-a[0]!)*dx+(z!-a[1]!)*dz)/L;
    const isCentre=s.part.includes(".northSlab.bay"+relief.bay+".");
    expect(dist).toBeLessThanOrEqual((isCentre?relief.depthEstimateM:0)+.0002);
    if(dist>.0002){
     expect(isCentre).toBe(true);
     expect(y).toBeGreaterThanOrEqual(relief.undersideY-.0002);
     expect(y).toBeLessThanOrEqual(26.811);
     expect(x!).toBeGreaterThanOrEqual(cell[0]);expect(x!).toBeLessThanOrEqual(cell[2]);
     expect(z!).toBeGreaterThanOrEqual(cell[1]);expect(z!).toBeLessThanOrEqual(cell[3]);
     protrusion=Math.max(protrusion,dist);
    }
    expect(u).toBeGreaterThanOrEqual(-.0002);
    expect(u).toBeLessThanOrEqual(L+.0002);
    expect(y).toBeGreaterThanOrEqual(0);
    min=Math.min(min,dist);maxY=Math.max(maxY,y!);
   }
  }
  expect(min).toBeCloseTo(-.035,3);
  expect(maxY).toBe(27);expect(protrusion).toBeCloseTo(relief.depthEstimateM,3);
  for(const part of modelReceipts[n.owner]){
   expect(meshes.some(m=>(m.surfaces??[]).some(s=>s.part===`kondratovo.mulyanka.${n.owner}.${part.src.partId}.roof`
    &&Math.abs(m.positions[m.indices[s.firstIndex]!*3+1]!-part.h)<.001))).toBe(true);
  }
 });
 it("keeps the bands at every LOD but simplifies glazing frames and intermediate rows",()=>{
  const nSurf=(l:"near"|"mid"|"far",budget=l)=>surfaces(render(l,budget)).filter(p=>p.part.includes(".northSlab."));
  const a=nSurf("near"),b=nSurf("mid"),c=nSurf("far"),d=nSurf("near","far");
  expect(a.length).toBeGreaterThan(b.length);
  expect(b.length).toBeGreaterThan(c.length);
  expect(c.length).toEqual(d.length);
  for(const s of [a,b,c])for(const bay of [2,6])expect(s.some(r=>r.part.includes(`.northSlab.bay${bay}.`))).toBe(true);
  for(const s of [a,b])for(const part of ["bulkReturnLeft","bulkReturnRight","bulkUnderside","bulkCap"])
   expect(s.some(r=>r.part.endsWith(part))).toBe(true);
  for(const s of [c,d])expect(s.some(r=>r.part.includes(".bulk")||r.part.includes(".reveal"))).toBe(false);
 });
});
