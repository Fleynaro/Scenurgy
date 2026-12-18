import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {yablokovaSix,yablokovaSixCells,yablokovaSixCellBounds,drawKondratovoYablokovaSix as draw,yablokovaSixSource as s} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/northeast-expansion/yablokova-six";
const r=s.fragment.ring;
const area=(p:number[][])=>Math.abs(p.reduce((a,b,i)=>{const n=p[(i+1)%p.length]!;return a+b[0]!*n[1]!-b[1]!*n[0]!;},0))/2;
describe("Yablokova 6, one indivisible surveyed house",()=>{
 it("binds the internal №6 label to one concave 20-vertex source and an area-conserving roof at original height",()=>{
  expect([s.id,s.labelId,s.labelIndex,s.number,s.fragment.index,s.fragment.tile,s.registeredEntrances,s.heightM]).toEqual(["6013131836","6013133266",1229,"6",1256,"15/21492/9901",0,48]);
  expect(s.fragment.vectorSha256).toMatch(/^[a-f0-9]{64}$/);expect(r).toHaveLength(20);expect(s.fragment.roofTriangles).toHaveLength(18);
  expect(s.fragment.roofTriangles.reduce((sum,t)=>sum+area(t.map(i=>r[i]!)),0)).toBeCloseTo(area(r),6);
  const a=new Survey("near");draw(a,undefined,"archive");const all=a.model().meshes.flatMap(m=>Array.from(m.positions));for(const [x,z] of r)
   expect(all.some((e,i)=>i%3===0&&Math.abs(e-x!)<.00008&&all[i+1]===48&&Math.abs(all[i+2]!-z!)<.00008)).toBe(true);
 });
 it("draws in a single owning cell; its true extended bounds contain the geometry beyond two neighbouring cell lines",()=>{
  const [owner]=yablokovaSixCells;expect(owner).toBe("x10-z7"); for(const other of ["x9-z7","x10-z6"])expect(draw(new Survey("near"),other)).toBeUndefined();
  const b=yablokovaSixCellBounds[owner]!;expect(b[0]).toBeLessThan(960);expect(b[1]).toBeLessThan(672);const counts=[];
  for(const lod of ["near","mid","far"] as const){const d=new Survey(lod);draw(d,owner);const mesh=d.model().meshes,tris=mesh.reduce((n,m)=>n+m.indices.length/3,0);
   const coords=mesh.flatMap(m=>Array.from(m.positions));const x=coords.filter((_,i)=>i%3===0),z=coords.filter((_,i)=>i%3===2);
   const ext=[Math.min(...x),Math.min(...z),Math.max(...x),Math.max(...z)];for(const [i,v] of ext.entries()){expect(Math.abs(v-b[i]!)).toBeLessThan(.0002);if(i<2)expect(v).toBeGreaterThanOrEqual(b[i]!);else expect(v).toBeLessThanOrEqual(b[i]!);}
   expect(yablokovaSix.card.build({lod}).meshes.reduce((n,m)=>n+m.indices.length/3,0)).toBe(tris);counts.push(tris);
  }expect(counts[0]).toBeLessThan(2200);expect(counts[0]).toBeGreaterThan(counts[1]!);expect(counts[1]).toBeGreaterThan(counts[2]!);expect(counts[2]).toBeLessThan(500);
 });
 it("uses only the supported east wall and northwest painted end, no door or driveway inferred",()=>{
  const d=new Survey("near"),facts=draw(d)!;const parts=d.model().meshes.flatMap(m=>(m.surfaces??[]).map(a=>a.part));expect(facts.visibleBays).toBe(6);expect(facts.stationCount).toBe(3);
  expect(parts.some(p=>p.includes(".s19.paint."))).toBe(true);expect(parts.some(p=>p.includes(".s2.course."))).toBe(true);
  expect(parts.some(p=>/entrance|driveway|stairs|\.s1[0-8]\.(?:glass|frame|paint)/i.test(p))).toBe(false);
 });
});