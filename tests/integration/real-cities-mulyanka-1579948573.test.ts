import {describe,expect,it,vi} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {archiveHouse1579948573Evidence,block1579948573} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/house-1579948573";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/source.json";

const id="1579948573",prefix="kondratovo.mulyanka."+id,parts=source.groups[id];
const main=parts.find(p=>p.src.partId==="1579955873")!,annex=parts.find(p=>p.src.partId==="6986142090")!;
describe("Mulyanka's photographed blind frontage and exact joined source parcels",()=>{
 it.each(["near","mid","far"] as const)("keeps one owner, signed exterior edges, exact ground outline, and 6m top in %s",lod=>{
  const d=new Survey(lod),sp=vi.spyOn(d,"tri");
  expect(block1579948573(d,"x10-z16")).toBe(false);
  expect(sp.mock.calls).toHaveLength(0);
  expect(block1579948573(d,"x11-z16")).toBe(true);
  expect(main.h).toBe(6);expect(annex.h).toBe(3);
  const a=archiveHouse1579948573Evidence;
  expect([main.src.index,a.index,a.edge,a.tile]).toEqual([691,691,2,"15/21492/9900"]);
  const ts=sp.mock.calls,roof=ts.filter(t=>t[1]==="verifiedHipRoof");
  expect(roof).toHaveLength(6);
  const maxY=Math.max(...ts.flatMap(t=>[t[3][1],t[4][1],t[5][1]]));
  expect(maxY).toBe(6);
  for(const u of main.rings[0]!)expect(roof.some(t=>t.slice(3,6).some(p=>{
   if(!Array.isArray(p))return false;
   return p[0]===u[0]&&p[2]===u[1]&&p[1]===a.eaveEstimateM;
  }))).toBe(true);
  const ring=main.rings[0]!,signed=ring.reduce((s,p,i)=>{const a=ring[(i+1)%ring.length]!;return s+p[0]!*a[1]!-p[1]!*a[0]!;},0);
  const projected=roof.reduce((s,[,,,a,b,c])=>s+Math.abs((b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]))*.5,0);
  expect(projected).toBeCloseTo(Math.abs(signed)*.5,7);
  const painted=ts.filter(t=>t[1]==="seenBlindMasonry");
  expect(painted).toHaveLength(2);
  expect(painted.every(t=>t[0].includes(main.src.partId+".facade.2.seenMasonry"))).toBe(true);
  expect(ts.some(t=>/(door|entrance|glaz)/i.test(t[1]))).toBe(false);
  const roofAnnex=ts.filter(t=>t[0]===prefix+"."+annex.src.partId+".roof");
  expect(roofAnnex).toHaveLength(annex.roof.length);
  for(const row of roofAnnex)expect(row.slice(3,6).every(p=>Array.isArray(p)&&p[1]===annex.h)).toBe(true);
 });
 it("keeps the cheap whole-district archive model, without additional roof pieces",()=>{
  const d=new Survey("near","near",true),spy=vi.spyOn(d,"tri");
  block1579948573(d,"x11-z16");expect(spy.mock.calls.some(t=>t[1]==="verifiedHipRoof")).toBe(false);
 });
});
