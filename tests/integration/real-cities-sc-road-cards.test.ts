import {describe,it,expect} from "vitest";
import {southCentralRoadOwners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/centerline-cards";
import tile from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
describe("Kondratovo | six independently inspectable complete road centreline owners",()=>{
 it("copies measured paths corner-for-corner, never shifts them or turns every stub into a named street",()=>{
  expect(new Set(southCentralRoadOwners.map(r=>r.source.main.id)).size).toBe(6);
  expect(southCentralRoadOwners.filter(r=>r.source.labelId!==null).map(r=>r.source.labelId)).toEqual(["3007608"]);
  let length=0;
  for(const {source:s} of southCentralRoadOwners){
   expect(s.main).toEqual(tile.streets.find(f=>f.id===s.main.id&&f.kind==="road"));
   const p=s.main.lines![0]!,l=p.slice(1).reduce((a,b,i)=>a+Math.hypot(b[0]-p[i]![0],b[1]-p[i]![1])/100,0);
   expect(s.lengthM).toBeCloseTo(l,2);length+=l;
   for(const c of s.context){
    expect(c.id).not.toBe(s.main.id);expect(tile.streets.some(x=>x.id===c.id&&x.kind===c.kind)).toBe(true);
    for(const shape of c.polys??[]){const n=shape.rings.flat().length+(shape.extra?.length??0);
     expect(shape.roof.length).toBeGreaterThan(0);expect(shape.roof.length%3).toBe(0);
     expect(Math.max(...shape.roof)).toBeLessThan(n);}
   }
  }expect(length).toBeCloseTo(557.79,1);
 });
 it("draws each selection alone, recentered for native Models; far keeps its full road and no surrounding streets",async()=>{
  for(const {card,source} of southCentralRoadOwners){
   const f=await card.build({lod:"far"}),n=await card.build({lod:"near"});
   expect(f.meshes).toHaveLength(1);const deck=f.meshes[0]!;
   expect(deck.surfaces!.length).toBe(1);expect(deck.surfaces![0]!.part).toContain(".f"+source.main.id+".road");
   expect(f.stage?.camera).toHaveLength(7);expect(n.meshes.length).toBeGreaterThan(f.meshes.length);
   for(const m of n.meshes){expect(m.positions.every(Number.isFinite)).toBe(true);}
   expect(f.facts!["Context surface fragments"]).toBe(0);expect(n.facts!["Context surface fragments"]).toBe(source.context.length);
   const cx=Math.max(...deck.positions.filter((_,i)=>i%3===0))+Math.min(...deck.positions.filter((_,i)=>i%3===0));
   expect(Math.abs(cx)).toBeLessThan(3);
  }
 });
});