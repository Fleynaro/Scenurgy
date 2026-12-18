import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {swDraftOwners,swDraftIds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/draft-sw";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
const tile=data as unknown as AreaTile;
const owners=tile.buildings.filter(g=>swDraftIds.includes(g.id));
describe("Kondratovo southwest independent first-pass exteriors",()=>{
 it("binds exactly 65 existing source groups / 82 parts; no existing address is overwritten",()=>{
  expect(owners.length).toBe(65);expect(owners.flatMap(g=>g.parts)).toHaveLength(82);
  expect(swDraftIds).not.toContain("105861801");expect(swDraftIds).not.toContain("1580487354");
 });
 it.each(["near","mid","far"] as const)("retains each archived envelope in source mode at %s",lod=>{
  for(const g of owners){const s=new Survey(lod);swDraftOwners[g.id]!(s,g,"archive");const all=s.model().meshes;
   const source=g.parts.flatMap(p=>p.polys.flatMap(x=>x.rings.flat()));
   const xs=source.map(v=>v[0]/100),zs=source.map(v=>v[1]/100);
   const v=all.flatMap(m=>Array.from(m.positions)),mm=(i:number)=>{const a=v.filter((_,k)=>k%3===i);return [Math.min(...a),Math.max(...a)]};
   for(const [pos,real] of [[0,xs],[2,zs]] as const){expect(mm(pos)[0]).toBeCloseTo(Math.min(...real),4);expect(mm(pos)[1]).toBeCloseTo(Math.max(...real),4);}
   expect(mm(1)[1]).toBeCloseTo(Math.max(...g.parts.map(p=>p.h??.013)),4);expect(v.every(Number.isFinite)).toBe(true);
   for(const m of all)expect(m.surfaces!.every(t=>t.part.includes("g"+g.id+"."))).toBe(true);
  }
 });
 it("keeps no-height footprints flat; offers tentative photo and original height for No.52",()=>{
  for(const id of ["1580487264"]){const s=new Survey("near");swDraftOwners[id]!(s,owners.find(g=>g.id===id)!);
   const a=s.model().meshes;expect(a.every(m=>Array.from(m.positions).filter((_,i)=>i%3===1).every(y=>Math.abs(y-.013)<1e-5))).toBe(true);}
  const n19=owners.find(g=>g.id==="1580487334")!;for(const [mode,y] of [["archive",.013],["panorama",9.9]] as const){
   const s=new Survey("near");swDraftOwners[n19.id]!(s,n19,mode);const m=s.model().meshes;
   expect(Math.max(...m.flatMap(q=>Array.from(q.positions).filter((_,i)=>i%3===1)))).toBeCloseTo(y,4);
   const tags=m.flatMap(q=>q.surfaces!.map(v=>v.part));expect(tags.some(n=>n.includes("eastRake"))).toBe(mode==="panorama");expect(tags.some(n=>/door|window/i.test(n))).toBe(false);}
  const id="1580486774",g=owners.find(g=>g.id===id)!;
  for(const [mode,y] of [["archive",3],["panorama",7.65]] as const){const s=new Survey("near");swDraftOwners[id]!(s,g,mode);
   const meshes=s.model().meshes;expect(Math.max(...meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)))).toBeCloseTo(y,4);
   const names=meshes.flatMap(m=>m.surfaces!.map(r=>r.part));expect(names.some(p=>p.includes("atticPane"))).toBe(mode==="panorama");}
 });
});
