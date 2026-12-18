import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNaberezhnayaWestLink,naberezhnayaWestLinkSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-west-link";
import {drawOchreSlobodskayaHome,ochreSlobodskayaHome} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-west-link/g1580384754-observed";
import {g1580384754Source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-west-link/g1580384754";
const names=(q:Survey)=>q.model().meshes.flatMap(m=>m.surfaces??[]).map(s=>s.part);
const roof=(q:Survey)=>q.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1));
describe("View-confirmed ochre home at the Slobodskaya connector",()=>{
 it("binds the covered north and west walls to exact recorded corner directions",()=>{
  const ring=g1580384754Source.parts[0].polys[0].rings[0];
  const n=ochreSlobodskayaHome.northEdge,w=ochreSlobodskayaHome.westEdge;
  expect(naberezhnayaWestLinkSource.owners.find(x=>x.id===ochreSlobodskayaHome.sourceGroup)?.sourceRefs.map(p=>p[1])).toEqual([922,927]);
  expect(ring[(n+1)%4]![0]-ring[n]![0]).toBeGreaterThan(1000);
  expect(ring[(w+1)%4]![1]-ring[w]![1]).toBeGreaterThan(1500);
  expect(g1580384754Source.parts.map(p=>p.h)).toEqual([6,3]);
 });
 it("keeps the original projected roof coverage and the measured maximum",()=>{
  let near=new Survey("near");drawOchreSlobodskayaHome(near);expect(Math.max(...roof(near))).toBeCloseTo(6,5);
  const m=near.model().meshes, areas:Record<string,number>={};
  for(const q of m)for(const s of q.surfaces??[]){if(!s.part.endsWith(".roof"))continue;
   for(let i=s.firstIndex;i<s.firstIndex+s.indexCount;i+=3){
    const a=q.indices[i]!*3,b=q.indices[i+1]!*3,c=q.indices[i+2]!*3;
    const dx=q.positions[b]!-q.positions[a]!, dz=q.positions[b+2]!-q.positions[a+2]!;
    const ux=q.positions[c]!-q.positions[a]!, uz=q.positions[c+2]!-q.positions[a+2]!;
    areas[s.part]=(areas[s.part]??0)+Math.abs(dx*uz-ux*dz)*.5;
   }
  }
  for(const p of g1580384754Source.parts){
   const ring=p.polys[0].rings[0];
   const expected=Math.abs(ring.reduce((r,a,i)=>{const b=ring[(i+1)%ring.length]!;return r+a[0]*b[1]-a[1]*b[0];},0))/20000;
   expect(areas["kondratovo.slobNorth.g1580384754.p"+p.id+".roof"]).toBeCloseTo(expected,2);
  }
  expect(names(near).some(p=>/entry|door|gate|road|route/i.test(p))).toBe(false);
  const far=new Survey("far");expect(drawOchreSlobodskayaHome(far).windows).toBe(0);
  expect(names(far).some(p=>/mullion|sill/i.test(p))).toBe(false);
 });
 it("uses one replacement owner and never removes the joined asphalt when filtering",()=>{
  const s=new Survey("near"),only=new Survey("near"),cap=new Survey("near");
  const fullStats=drawNaberezhnayaWestLink(s,"x5-z1"),partial=drawNaberezhnayaWestLink(only,"x5-z1",false,false);
  drawNaberezhnayaWestLink(cap,"x5-z1",true);
  expect(fullStats.roadTriangles).toBe(partial.roadTriangles);
  expect(partial.groups).toBe(1);
  expect(names(s).some(p=>p.startsWith("kondratovo.slobNorth."))).toBe(true);
  expect(names(s).some(p=>p.startsWith("rough1580384754."))).toBe(false);
  expect(names(cap).some(p=>p.startsWith("rough1580384754."))).toBe(true);
  expect(names(cap).some(p=>p.startsWith("kondratovo.slobNorth."))).toBe(false);
 });
});
