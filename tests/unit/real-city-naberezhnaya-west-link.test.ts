import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNaberezhnayaWestLink,naberezhnayaWestLinkCells,naberezhnayaWestLinkHouses,naberezhnayaWestLinkSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-west-link";
import first from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/naberezhnaya/source.json";
import north from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-north/source.json";
const triangles=(s:Survey)=>s.model().meshes.reduce((a,m)=>a+m.indices.length/3,0);
describe("Recorded lower Slobodskaya–Naberezhnaya connector",()=>{
 it("binds the two recorded road-junction controls on the unchanged class-7 centerline",()=>{
  const s=naberezhnayaWestLinkSource;
  expect(s.roadId).toBe("12000278");
  expect(s.joinWest).toEqual([482.957883,167.594839]);
  expect(s.joinEast).toEqual([591.602515,184.849048]);
  expect(s.lengthM).toBeCloseTo(110.375,2);expect(s.widthM).toEqual([4.8,6.5]);expect(s.taperM).toBe(28);
  expect(s.clippedPriorAreaM2).toBeGreaterThan(30);
  const old=Object.values(north.triangles).flat().concat(Object.values(first.triangles).flat());
  for(const t of Object.values(s.triangles).flat()){
   const x=t.reduce((a,p)=>a+p[0]!,0)/3,z=t.reduce((a,p)=>a+p[1]!,0)/3;
   expect(old.some(o=>{
    const d=o.map((a,i)=>{const b=o[(i+1)%3]!,dx=b[0]!-a[0]!,dz=b[1]!-a[1]!;
      return (dx*(z-a[1]!)-dz*(x-a[0]!))/Math.hypot(dx,dz);});
    return d.every(n=>n>1.3)||d.every(n=>n< -1.3);
   })).toBe(false);
  }
 });
 it("adds only six original owners and keeps road visible when archive shells are filtered",()=>{
  const s=naberezhnayaWestLinkSource,legacy=new Set(["1580384164",...first.owners.map(o=>o.id),...north.owners.map(o=>o.id)]);
  const owners=s.owners.map(o=>o.id);
  expect(new Set(owners).size).toBe(6);expect(owners.some(id=>legacy.has(id))).toBe(false);
  expect(Object.keys(naberezhnayaWestLinkHouses).sort()).toEqual([...owners].sort());
  expect(s.owners.reduce((a,o)=>a+o.parts,0)).toBe(7);
  for(const h of Object.values(naberezhnayaWestLinkHouses))expect(h.place(new Survey("near"),"archive").inferredHeights).toBe(0);
  const n=new Survey("near"),far=new Survey("far"),raw=new Survey("mid"),summary=drawNaberezhnayaWestLink(n);
  expect(naberezhnayaWestLinkCells.sort()).toEqual(["x5-z1","x5-z2","x6-z1"]);
  expect(drawNaberezhnayaWestLink(far,undefined,true)).toEqual(summary);
  const reviewedOnly=drawNaberezhnayaWestLink(raw,undefined,false,false);
  expect(reviewedOnly.groups).toBe(1);expect(reviewedOnly.roadTriangles).toBe(summary.roadTriangles);
  expect(triangles(raw)).toBeGreaterThan(summary.roadTriangles);expect(triangles(far)).toBeLessThan(triangles(n));
 });
});
