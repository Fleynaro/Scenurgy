import {expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {magnitOneG} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/observed-frontages/magnit-one-g";
import {krasavinskyMarket} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/observed-frontages/krasavinsky-market";
import {southOne} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/observed-frontages/south-one";
import oneG from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/observed-frontages/magnit-one-g.source.json";
import mall from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/observed-frontages/krasavinsky-market.source.json";
import one from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/observed-frontages/south-one.source.json";

const assets=[magnitOneG,krasavinskyMarket,southOne] as const;
it("reproduces three distinct whole source outlines and retains source heights",()=>{
 for(const local of [oneG,mall,one]){
  const owner=areaTiles.find(t=>t.key===local.ownerTile);
  expect(owner?.buildings.find(g=>g.id===local.id)).toEqual({id:local.id,refs:local.refs,parts:local.parts});
 }
 const sources=new Set(assets.map(a=>a.id));expect(sources.size).toBe(3);
 for(const a of assets){
  const d=new Survey("near");const facts=a.place(d,"archive");
  const vertices=d.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1));
  expect(facts.displayedRoofMaxM).toBe(6);expect(Math.max(...vertices)).toBeLessThan(6.09);
 }
});
it("retains sealed photo-matched exteriors at three LODs without people, cars or image decals",()=>{
 const totals:Record<LOD,number>={near:0,mid:0,far:0};
 for(const lod of ["near","mid","far"] as const){
  const d=new Survey(lod);
  for(const o of assets){const f=o.place(d);expect(f.verifiedPublicStations).toBeGreaterThanOrEqual(3);expect(f.exactWallEdges).toBeGreaterThan(6);}
  const m=d.model().meshes;
  for(const a of m){
   expect(a.surfaceMap).toBeUndefined();expect(Array.from(a.positions).every(Number.isFinite)).toBe(true);
   expect(a.indices.length%3).toBe(0);expect(a.positions.length/3).toBeGreaterThanOrEqual(Math.max(...a.indices)+1);
  }
  totals[lod]=m.reduce((n,a)=>n+a.indices.length/3,0);
  const faces=m.flatMap(x=>x.surfaces?.map(q=>q.part)??[]);
  for(const id of ["6181363029","57228051","1580484964"])expect(faces.some(f=>f.startsWith("kondratovo."+id))).toBe(true);
  expect(faces.some(f=>f.endsWith(".foldedRoof"))).toBe(true);expect(faces.some(f=>f.includes("glassPavilion"))).toBe(true);
 }
 expect(totals.near).toBeGreaterThan(totals.far);expect(totals.far).toBeLessThan(2500);
});

it("keeps the verified brick return along the marked stalls, without duplicating the main storefront",()=>{
 const edge="kondratovo."+oneG.id+"."+oneG.id+".outline0.edge0.";
 for(const lod of ["near","mid","far"] as const){
  const scene=new Survey(lod),facts=magnitOneG.place(scene);
  const s=scene.model().meshes.flatMap(m=>(m.surfaces??[]).map(q=>({m,q})));
  const side=s.filter(({q})=>q.part.startsWith(edge+"5."));
  expect(facts).toMatchObject({sourceGroup:oneG.id,displayedRoofMaxM:6,exactWallEdges:7});
  expect(side.some(({q})=>q.part===edge+"5.wall"&&q.partType==="real-cities:masonryWall")).toBe(true);
  expect(side.some(({q})=>/showcase|displayWide|raisedSign/.test(q.part)||q.part.includes(".mark."))).toBe(false);
  expect(side.filter(({q})=>q.partType==="real-cities:windowGlazing").map(({q})=>q.part.slice((edge+"5.").length)).sort())
   .toEqual(["returnCorner.glass","returnDoor.glass","returnUpperPair.glass"]);
  const midpoint=(item:(typeof s)[number])=>{
   const {m,q}=item,ys=Array.from(m.indices.slice(q.firstIndex,q.firstIndex+q.indexCount),i=>m.positions[i*3+1]!);
   return [Math.min(...ys),Math.max(...ys)];
  };
  const sideCorner=side.find(({q})=>q.part===edge+"5.returnCorner.glass")!;
  const mainCorner=s.find(({q})=>q.part===edge+"4.eastWrappedCorner.glass")!;
  expect(midpoint(sideCorner)).toEqual(midpoint(mainCorner));
  expect(s.some(({q})=>q.part===edge+"4.displayWide.glass")).toBe(true);
  const lower=side.find(({q})=>q.part===edge+"5.returnDoor.glass")!;
  expect(midpoint(lower)[0]).toBeLessThan(.12);expect(midpoint(lower)[1]).toBeLessThan(2.2);
 }
});
