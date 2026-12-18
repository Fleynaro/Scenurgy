import {describe,expect,it} from "vitest";
import {drawVodoprovodnayaHousing, vodoprovodnayaHousingCell, vodoprovodnayaHousingSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-frontage/g5651297277";
import {reviewedEastEdge,reviewedEastFaceEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-frontage/east-public-wall";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
const tags=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
const tris=(s:Survey)=>s.model().meshes.reduce((a,m)=>a+m.indices.length/3,0);
describe("Photographed east frontage of the Vodoprovodnaya tower",()=>{
 it("binds only the three evidenced shell edges and retains the signed seam and heights",()=>{
  const shell=vodoprovodnayaHousingSource.parts.find(p=>p.id===reviewedEastFaceEvidence.partId)!;
  expect(shell.fragments.map(f=>[f.tile,f.index])).toEqual([["15/21491/9901",885],["15/21491/9902",806]]);
  expect(shell.heightM).toBe(48);expect(vodoprovodnayaHousingSource.archiveEntranceCount).toBe(0);
  expect(reviewedEastFaceEvidence.witnesses).toHaveLength(3);
  const primary=shell.fragments[0]!;
  expect([1,2,4].map(k=>reviewedEastEdge(shell.id,primary.tile,primary.index,0,k)?.bays)).toEqual([6,5,4]);
  for(const [tile,index,run,k] of [[primary.tile,885,1,1],[primary.tile,885,0,3],["15/21491/9902",806,0,1]] as const)
   expect(reviewedEastEdge(shell.id,tile,index,run,k)).toBeUndefined();
 });
 it("keeps all new details off the strict shell, and uses three monotonically cheaper LODs",()=>{
  const n=new Survey("near"),m=new Survey("mid"),f=new Survey("far"),raw=new Survey("near");
  const actual=[n,m,f].map(s=>drawVodoprovodnayaHousing(s,vodoprovodnayaHousingCell)!);
  expect(actual.map(x=>x.eastReviewedWalls)).toEqual([3,3,3]);
  expect(actual.map(x=>x.eastReviewedBanks)).toEqual([240,240,120]);
  for(const x of actual){expect(x.maxHeightM).toBe(48);expect(x.registeredEntrances).toBe(0);}
  const archive=drawVodoprovodnayaHousing(raw,vodoprovodnayaHousingCell,false)!;
  expect(archive.eastReviewedWalls).toBe(0);expect(archive.eastReviewedBanks).toBe(0);
  const ids=tags(n).filter(p=>p.includes(".reviewedEast."));
  expect(new Set(ids.map(v=>v.split(".reviewedEast.")[0])).size).toBe(3);
  expect(ids.some(v=>v.endsWith(".recessedOpening"))).toBe(true);
  expect(tags(raw).some(v=>v.includes(".reviewedEast."))).toBe(false);
  expect(tris(f)).toBeLessThan(tris(m));expect(tris(m)).toBeLessThan(tris(n));
 });
});