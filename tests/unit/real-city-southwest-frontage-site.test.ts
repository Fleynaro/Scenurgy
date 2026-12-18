import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSouthwestFrontageSite,southwestFrontageSiteBounds,southwestFrontageSiteEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/frontage-site";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/frontage-site.generated.json";
import roads from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/surfaces.generated.json";

import earlierDetails from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/street-detail.generated.json";

const inside=(t:number[][],p:number[])=>{
 const signs=t.map((a,i)=>{const b=t[(i+1)%3]!;return (b[0]!-a[0]!)*(p[1]!-a[1]!)-(b[1]!-a[1]!)*(p[0]!-a[0]!);});
 return signs.every(z=>z>1e-5)||signs.every(z=>z< -1e-5);
};
const surfaces=Object.values(roads.cells).flatMap(c=>Object.values(c).flat()) as number[][][];
describe("The two verified Southwest public-site pieces",()=>{
 it("ties the entrance-side lawn to its map source and adds no coplanar areas inside the roadway",()=>{
  expect(southwestFrontageSiteEvidence.sourceLawn.id).toBe("1099659");
  expect(southwestFrontageSiteEvidence.sourceLawn.row).toBe(70);
  expect(southwestFrontageSiteEvidence.witnesses.tower).toHaveLength(4);
  expect(data.timberFence.length).toBeGreaterThan(0);
  expect(Object.keys(data.metrics).sort()).toEqual(["cornerFootLink","galleryWalk","lawn1099659","openCourtMouth"]);
  for(const group of Object.values(data.cells))for(const t of Object.values(group).flat() as number[][][]){
   const p=[t.reduce((n,x)=>n+x[0]!,0)/3,t.reduce((n,x)=>n+x[1]!,0)/3];
   expect(surfaces.some(s=>inside(s,p))).toBe(false);
  }
  for(const f of earlierDetails.plants)for(const theta of Array.from({length:12},(_,i)=>i*Math.PI/6)){
   const r=f.radius*.90,p=[f.center[0]!+Math.cos(theta)*r,f.center[1]!+Math.sin(theta)*r];
   expect(Object.values(data.cells).flatMap(c=>Object.values(c).flat() as number[][][]).some(t=>inside(t,p)),f.id).toBe(false);
  }
  for(const f of data.timberFence)for(const p of f)expect(surfaces.some(s=>inside(s,p))).toBe(false);
  const a=new Survey("near"),b=new Survey("far"),count=drawSouthwestFrontageSite(a);
  expect(drawSouthwestFrontageSite(b)).toBe(count);
  expect(Object.keys(southwestFrontageSiteBounds).reduce((n,k)=>n+drawSouthwestFrontageSite(new Survey("near"),k),0)).toBe(count);
  const verts=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length,0);
  expect(verts(a)).toBeGreaterThan(verts(b)); // Near wood divisions are cheaper at distance.
 });
});
