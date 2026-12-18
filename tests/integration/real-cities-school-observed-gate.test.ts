import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {schoolGateEvidence,schoolObservedGate as gate} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/school-observed-gate";
import {artemyevskayaPublicCellBounds,drawArtemyevskayaPublicShell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/artemyevskaya-public-shell";

describe("short school exterior from two street panoramas",()=>{
 it("records approximate provenance, a short span, and one existing public-sector owner",()=>{
  expect(schoolGateEvidence.registration).toBe("approximate-from-two-public-panoramas");
  expect(schoolGateEvidence.reference).toHaveLength(2);
  expect(gate.cell).toBe("x10-z9");
  expect(gate.span).toBeCloseTo(4.3,4);
  expect(gate.opening).toBeCloseTo(1.321,2);
  expect(artemyevskayaPublicCellBounds[gate.cell]).toEqual(gate.bounds);
  const a=new Survey("near"),b=new Survey("near");
  expect(drawArtemyevskayaPublicShell(a,gate.cell,true)?.sourceGroup).toBe("approx-school-gate");
  expect(drawArtemyevskayaPublicShell(b,"x9-z9",true)).toBeUndefined();
  expect(b.model().meshes).toHaveLength(0);
 });
 it("keeps all geometry grounded and inside the declared narrow frontage at every LOD",()=>{
  const counts=[];
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod),r=gate.place(s)!;expect(r.apronM2).toBe(5.5);expect(r.fenceSections).toBe(3);
   const p=s.model(),[w,z,e,n]=gate.bounds;counts.push(p.meshes.reduce((sum,m)=>sum+m.indices.length/3,0));
   for(const m of p.meshes)for(let i=0;i<m.positions.length;i+=3){
    expect(m.positions[i]!).toBeGreaterThanOrEqual(w);expect(m.positions[i]!).toBeLessThanOrEqual(e);
    expect(m.positions[i+1]!).toBeGreaterThanOrEqual(0);expect(m.positions[i+1]!).toBeLessThan(2.28);
    expect(m.positions[i+2]!).toBeGreaterThanOrEqual(z);expect(m.positions[i+2]!).toBeLessThanOrEqual(n);
   }
   expect(p.meshes.flatMap(m=>m.surfaces??[]).some(a=>/sign|lock|road/.test(a.part))).toBe(false);
  }
  expect(counts[0]!).toBeLessThanOrEqual(470);
  expect(counts[0]!).toBeGreaterThan(counts[1]!);expect(counts[1]!).toBeGreaterThan(counts[2]!);
  const overview=new Survey("far");expect(gate.place(overview,undefined,false)?.fenceSections).toBe(0);
  expect(overview.model().meshes.reduce((sum,m)=>sum+m.indices.length/3,0)).toBe(2);
 });
});
