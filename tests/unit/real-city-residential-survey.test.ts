import { describe, expect, it } from "vitest";
import { Survey, type LOD, type XYZ } from "../../asset-packs/real-cities/construction/observed-model";
import { buildStreetDressing, featureCards, parkingSlots } from "../../asset-packs/real-cities/perm/kondratovo/features";
import { placeFour } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-four";
import { fixedPoints } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/street-observations";
import four from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/karl-marx-4.json";
import six from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/karl-marx-6.json";
import sixA from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/karl-marx-6a.json";
// Test a moving ray in the **unmirrored source ENU**, which is also the coordinate
// system of the map road. A shadow/decal or mask which looks like a passage will fail.
const cp=(a:XYZ,b:XYZ):XYZ=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const minus=(a:XYZ,b:XYZ):XYZ=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dp=(a:XYZ,b:XYZ)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function hit(o:XYZ,d:XYZ,a:XYZ,b:XYZ,c:XYZ):boolean{
 const e=minus(b,a),f=minus(c,a),h=cp(d,f),det=dp(e,h);if(Math.abs(det)<.000001)return false;
 const s=minus(o,a),u=dp(s,h)/det;if(u<0||u>1)return false;
 const q=cp(s,e),v=dp(d,q)/det;if(v<0||u+v>1)return false;
 const t=dp(f,q)/det;return t>0&&t<18.4;
}
describe("Kondratovo native residential street survey",()=>{
 it("tracks real per-address volumes, fixture provenance and tile edge continuity",()=>{
  expect(new Set([four,six,sixA].map(h=>h.group)).size).toBe(3);
  expect(four.parts[0]!.source.map(row=>row[0])).toEqual([9902,9903]);
  const top=four.parts[0]!.rings[0]!,seam=16384;
  expect(top.some((p,i)=>p[1]===seam&&top[(i+1)%top.length]![1]===seam)).toBe(false);
  expect([four,six,sixA].map(h=>h.parts.length)).toEqual([1,8,7]);
  expect(six.parts.find(p=>p.id==="1580518574")?.height).toBe(6);
  expect(six.doors.length).toBe(0);
  expect(new Set([...four.doors,...sixA.doors].map(d=>d.source[2])).size).toBe(20);
  expect(new Set(featureCards.map(c=>c.id)).size).toBe(featureCards.length);
 });
 it("keeps all four park poses virtual and private access features out of the street",()=>{
  expect(parkingSlots).toHaveLength(4);expect(parkingSlots.every(s=>s.source.length>=2&&Number.isFinite(s.yawDegrees))).toBe(true);
  expect(parkingSlots.filter(s=>s.access==="reserved-unverified")).toHaveLength(1);
  expect(fixedPoints.plazaHeart.source.length).toBe(3);expect(fixedPoints.plazaHeart.lineResidualM).toBeLessThan(.25);
 });
 for(const lod of ["near","mid","far"] as LOD[])it(lod+" renders an open arch with intact overhead, not a tunnel painted over the wall",()=>{
  const d=new Survey(lod),f=placeFour(d),meshes=d.model().meshes;
  expect(f.verifiedPublicArches).toBe(1);
  const blocked=(y:number)=>{const dir:XYZ=[1,0,-.06752],o:XYZ=[8,y,-28.29-.06752*9.61];
    for(const m of meshes){const at=(i:number):XYZ=>[m.positions[3*i]!,m.positions[3*i+1]!,m.positions[3*i+2]!];
      for(let j=0;j<m.indices.length;j+=3){if(hit(o,dir,at(m.indices[j]!),at(m.indices[j+1]!),at(m.indices[j+2]!)))return true;}}
    return false;};
  expect(blocked(1.43)).toBe(false);expect(blocked(4.63)).toBe(false);expect(blocked(6.11)).toBe(true);
  const marks=new Set(meshes.flatMap(m=>m.surfaces??[]).map(s=>s.part.match(/measuredLoggia\.(\d+)\./)?.[1]).filter(x=>x!==undefined));
  expect(marks.size).toBe(8);
 });
 it("builds finite, labelled material ranges at every LOD with persistent coverage",()=>{
  const counts:number[]=[];
  for(const lod of ["near","mid","far"] as LOD[]){const result=buildStreetDressing(lod);
    expect(result.facts?.sourceBuildingVolumes).toBe(16);expect(result.facts?.observedSculptures).toBe(1);
    let tris=0;for(const m of result.meshes){expect(m.positions.every(Number.isFinite)).toBe(true);
      expect(m.surfaces?.reduce((a,r)=>a+r.indexCount,0)).toBe(m.indices.length);tris+=m.indices.length/3;}
    counts.push(tris);}
  expect(counts[0]!).toBeGreaterThan(counts[1]!);expect(counts[1]!).toBeGreaterThan(counts[2]!);
 });
});
