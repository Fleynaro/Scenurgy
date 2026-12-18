import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSouthwestMidStreetDetails,southwestMidStreetDetailBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/street-detail";
import input from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/street-detail.generated.json";
import roads from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/surfaces.generated.json";
const contains=(t:number[][],p:readonly number[])=>{
 const signs=t.map((a,i)=>{const b=t[(i+1)%3]!;return (b[0]!-a[0]!)*(p[1]!-a[1]!)-(b[1]!-a[1]!)*(p[0]!-a[0]!);});
 return signs.every(z=>z>=-.00001)||signs.every(z=>z<=.00001);
};
describe("Southwest street fixtures",()=>{
 it("counts unique streetside objects and never places a footprint on mapped road or walkway",()=>{
  const desired=[...input.plants,...input.lights,...input.fences];
  expect(desired.length).toBeGreaterThan(11);expect(new Set(desired.map(f=>f.id)).size).toBe(desired.length);
  const ts=Object.values(roads.cells).flatMap(c=>Object.values(c).flat()) as number[][][];
  const pts=desired.flatMap(f=>"center" in f?[f.center]:f.points.slice(1).flatMap((b,i)=>Array.from({length:14},(_,j)=>{
   const a=f.points[i]!,t=j/13;return [a[0]!*(1-t)+b[0]!*t,a[1]!*(1-t)+b[1]!*t];
  })));
  expect(pts.some(p=>ts.some(t=>contains(t,p)))).toBe(false);
  const s=new Survey("near");expect(drawSouthwestMidStreetDetails(s)).toBe(desired.length);
  expect(Object.keys(southwestMidStreetDetailBounds).reduce((n,k)=>n+drawSouthwestMidStreetDetails(new Survey("near"),k),0)).toBe(desired.length);
  const low=new Survey("far");drawSouthwestMidStreetDetails(low);
  expect(s.model().meshes.reduce((n,m)=>n+m.indices.length,0)).toBeGreaterThan(low.model().meshes.reduce((n,m)=>n+m.indices.length,0));
 });
});
