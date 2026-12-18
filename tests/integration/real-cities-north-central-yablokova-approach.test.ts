import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {
 drawKondratovoYablokovaApproach,yablokovaApproachSource as source,yablokovaApproachCells as cells,
 yablokovaApproachCellBounds as bounds,yablokovaApproachMetrics as metrics,yablokovaApproachRibbonWidthM,
} from "../../asset-packs/real-cities/perm/kondratovo/chunks/yablokova-approach";
import old from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/archive-inventory.json";

const emit=(id?:string)=>{const d=new Survey("mid"),f=drawKondratovoYablokovaApproach(d,id);
 return {f,d,m:d.model()};};
describe("Kondratovo north-east 7678982 continuity",()=>{
 it("continues exactly the published source segment, never a new identified road",()=>{
  const existing=old.streets.find(s=>s.kind==="road"&&s.id==="7678982")!;
  expect(existing.lines?.[0]?.at(-1)?.map(x=>x/100)).toEqual(source[0].cutoff.end);
  expect(existing.lines?.[0]?.at(-2)?.map(x=>x/100)).toEqual(source[0].cutoff.previous);
  expect(source.map(s=>[s.tile,s.index,s.id,s.roadClass])).toEqual([
   ["15/21491/9902",111,"7678982","7"],["15/21491/9901",111,"7678982","7"]]);
  expect(source[1].points[source[1].verifiedFork.nodeIndex]).toEqual(source[1].verifiedFork.point);
  expect(metrics.preservedPageGapM).toBeCloseTo(.03967,5);
  expect(metrics.oldToYablokovaM).toBeGreaterThan(623);
  expect(metrics.eastOfYablokovaTLengthM).toBeGreaterThan(105);
  expect(yablokovaApproachRibbonWidthM).toBe(6.5);
 });
 it("keeps a small isolated tile-seam skin and never emits a guessed junction or walkway",()=>{
  const {m,f}=emit();expect(f.id).toBe("7678982");
  expect(f.seamArea).toBeGreaterThan(.1);expect(f.seamArea).toBeLessThan(.35);
  expect(m.meshes.flatMap(a=>a.surfaces??[]).some(a=>a.part.includes("11855555")||/Sidewalk|Bridge/.test(a.part))).toBe(false);
  const [x,z]=source[0].cutoff.end,[e,n]=source[0].cutoff.previous,len=Math.hypot(x-e,z-n),
   dx=(x-e)/len,dz=(z-n)/len;
  for(const j of m.meshes)for(let i=0;i<j.positions.length;i+=3){
   // The existing capped road occupies the other tangent half-plane. The
   // tiny float32 world-position rounding does not constitute a duplicate strip.
   expect((j.positions[i]!-x)*dx+(j.positions[i+2]!-z)*dz).toBeGreaterThanOrEqual(-.0001);
  }
 });
 it("uses the same exact geometry for the full scene and the playable grid",()=>{
  const all=emit(),cases=cells.map(k=>[k,emit(k)] as const);
  const count=(r:ReturnType<typeof emit>)=>r.m.meshes.reduce((n,x)=>n+x.indices.length/3,0);
  expect(cells).toContain("x3-z2");expect(cells).toContain("x9-z8");
  expect(cases.reduce((v,[,r])=>v+count(r),0)).toBe(count(all));
  expect(cases.reduce((v,[,r])=>v+r.f.planArea,0)).toBeCloseTo(all.f.planArea,3);
  const empty=emit("x-9-z-9");expect(count(empty)).toBe(0);
  for(const [id,r] of cases){
   const b=bounds[id]!;expect(b).toHaveLength(4);expect(r.f.renderedCells).toBe(1);
   const [x,n]=id.match(/-?\d+/g)!.map(Number);
   // Cell names contain the separating literal '-z', not a negative sign.
   expect(b[0]).toBeGreaterThanOrEqual(x!*96-.00001);expect(b[2]).toBeLessThanOrEqual((x!+1)*96+.00001);
   expect(b[1]).toBeGreaterThanOrEqual(n!*96-.00001);expect(b[3]).toBeLessThanOrEqual((n!+1)*96+.00001);
  }
 });
});
