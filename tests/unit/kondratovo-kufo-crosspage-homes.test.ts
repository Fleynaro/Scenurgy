import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKufoninaNorthCrossPageHomes,drawKufoninaNorthCrossPageStreet,drawKufoninaNorthCrossPageOverview,kufoninaNorthCrossPageCards,kufoninaNorthCrossPageSource as input,kufoninaNorthCrossPageMetrics as metrics} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9899/kufonina-north-crosspage-homes";
import {drawNortheastMulyankaOuter,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer";
const visible=(s:Survey)=>s.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
describe("complete north Kufonina archive ownership",()=>{
 it("joins only both archive fragments and carries correct scale and one asset card per owner",()=>{
  expect(kufoninaNorthCrossPageCards.map(c=>c.id)).toEqual(["perm-kondratovo-archive-105902967","perm-kondratovo-archive-105886587"]);
  for(const [id,b] of Object.entries(input.houses)){
   const raw=metrics.owners[id as keyof typeof input.houses];
   expect(b.parts.map(p=>p.ref.tile)).toEqual(["15/21493/9900","15/21493/9899"]);
   expect(b.parts.every(p=>p.ref.partId===id)).toBe(true);
   expect(b.seamM).toBeCloseTo(.03966,5);
   expect(raw.bounds[3]).toBeGreaterThan(1925);
  }
  expect(input.houses["105902967"].wallHeightM).toBe(30);
  expect(input.houses["105886587"].wallHeightM).toBe(27);
  expect(input.sourceAxes.south.ref.id).toBe("6507644");
  expect(input.sourceAxes.north.ref.id).toBe("15222459");
  expect(metrics.northDriveM).toBeCloseTo(31.0188,4);
  expect(input.axisSeamM).toBeLessThan(.17);
 });
 it("keeps visible houses at Detail with Archive off and emits a compact flat overview",()=>{
  const counts=["near","mid","far"].map(l=>{
   const s=new Survey(l as "near"|"mid"|"far");
   expect(drawKufoninaNorthCrossPageHomes(s)).toBe(2);drawKufoninaNorthCrossPageStreet(s);
   const weld=visible(s).filter(k=>k.includes("observedTechnicalSeamPaint"));
   expect(weld.length).toBeGreaterThanOrEqual(2);
   const models=s.model({}).meshes;
   expect(Math.max(...models.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)))).toBe(30);
   return models.reduce((q,m)=>q+m.indices.length/3,0);
  });
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
  expect(counts[0]).toBeLessThan(2600);
  const a=new Survey("near");drawNortheastMulyankaOuter(a,"x19-z19",false);
  expect(visible(a).some(k=>k.includes("kondratovo.kufoninaNorth.105902967."))).toBe(true);
  expect(visible(a).some(k=>k.includes("kondratovo.kufoninaNorth.105886587."))).toBe(false);
  expect(mulyankaOuterCellBounds["x19-z19"]?.[3]).toBeGreaterThan(1931);
  const ov=new Survey("far");drawKufoninaNorthCrossPageOverview(ov);
  expect(visible(ov).filter(t=>t.startsWith("kondratovo.kufoninaNorth.overview.")).length).toBe(2);
  expect(Math.max(...ov.model({}).meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)))).toBeLessThan(.05);
 });
});
