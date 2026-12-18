import {describe,expect,it} from "vitest";
import {drawVodoprovodnayaHousing, vodoprovodnayaHousingCell, vodoprovodnayaHousingSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-frontage/g5651297277";
import {reviewedEastEdge,reviewedEastFaceEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-frontage/east-public-wall";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
const tags=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
const tris=(s:Survey)=>s.model().meshes.reduce((a,m)=>a+m.indices.length/3,0);
const cross=(a:readonly number[],b:readonly number[])=>a[0]!*b[1]!-a[1]!*b[0]!;
const sub=(a:readonly number[],b:readonly number[])=>[a[0]!-b[0]!,a[1]!-b[1]!];
function intercepts(from:readonly number[],to:readonly number[],a:number[],b:number[]){
 const ray=sub(to,from),line=sub(b,a),offset=sub(a,from),denom=cross(ray,line);
 if(Math.abs(denom)<1e-10)return false;
 const t=cross(offset,line)/denom,u=cross(offset,ray)/denom;
 return t>1e-6&&t<.998&&u>-.0002&&u<1.0002;
}
describe("Photographed east frontage of the Vodoprovodnaya tower",()=>{
 it("selects only exterior wall spans visible from at least two of the true public stations",()=>{
  const shell=vodoprovodnayaHousingSource.parts.find(p=>p.id===reviewedEastFaceEvidence.partId)!;
  expect(shell.fragments.map(f=>[f.tile,f.index])).toEqual([["15/21491/9901",885],["15/21491/9902",806]]);
  expect(shell.heightM).toBe(48);expect(vodoprovodnayaHousingSource.archiveEntranceCount).toBe(0);
  expect(reviewedEastFaceEvidence.witnesses).toHaveLength(3);
  const primary=shell.fragments[0]!;
  expect([1,3,4,6].map(k=>reviewedEastEdge(shell.id,primary.tile,primary.index,1,k)?.bays)).toEqual([2,4,6,3]);
  const all=shell.fragments.flatMap(f=>f.physicalWallRuns.flatMap((r,j)=>r.slice(1).map((b,i)=>({f,j,k:i+1,a:r[i]!,b}))));
  let visible=0;
  for(const {f,j,k,a,b} of all){
   if(!reviewedEastEdge(shell.id,f.tile,f.index,j,k))continue;
   visible++;
   const dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,l=Math.hypot(dx,dz),mid=[(a[0]!+b[0]!)*.5,(a[1]!+b[1]!)*.5];
   const viewing=reviewedEastFaceEvidence.streetCameras.filter(c=>{
    const v=sub(c,mid);
    return (v[0]!*dz-v[1]!*dx)/l>1&&!all.some(o=>intercepts(c,mid,o.a,o.b));
   });
   expect(viewing.length).toBeGreaterThanOrEqual(2);
  }
  expect(visible).toBe(5);
  for(const [tile,index,run,k] of [[primary.tile,885,0,1],[primary.tile,885,0,2],[primary.tile,885,0,4],["15/21491/9902",806,0,1]] as const)
   expect(reviewedEastEdge(shell.id,tile,index,run,k)).toBeUndefined();
 });
 it("keeps all new details off the strict shell, and uses three monotonically cheaper LODs",()=>{
  const n=new Survey("near"),m=new Survey("mid"),f=new Survey("far"),raw=new Survey("near");
  const actual=[n,m,f].map(s=>drawVodoprovodnayaHousing(s,vodoprovodnayaHousingCell)!);
  expect(actual.map(x=>x.eastReviewedWalls)).toEqual([5,5,5]);
  expect(actual.map(x=>x.eastReviewedBanks)).toEqual([272,272,136]);
  for(const x of actual){expect(x.maxHeightM).toBe(48);expect(x.registeredEntrances).toBe(0);}
  const archive=drawVodoprovodnayaHousing(raw,vodoprovodnayaHousingCell,false)!;
  expect(archive.eastReviewedWalls).toBe(0);expect(archive.eastReviewedBanks).toBe(0);
  const ids=tags(n).filter(p=>p.includes(".reviewedEast."));
  expect(new Set(ids.map(v=>v.split(".reviewedEast.")[0])).size).toBe(5);
  expect(ids.some(v=>v.endsWith(".recessedOpening"))).toBe(true);
  expect(tags(raw).some(v=>v.includes(".reviewedEast."))).toBe(false);
  expect(tris(f)).toBeLessThan(tris(m));expect(tris(m)).toBeLessThan(tris(n));
 });
});