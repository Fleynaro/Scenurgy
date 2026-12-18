import {describe,expect,it} from "vitest";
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
  expect(faces.some(f=>f.endsWith(".foldedRoof"))).toBe(true);expect(faces.some(f=>f.startsWith("kondratovo.57228051.6987489530.")&&f.includes(".glazedPavilionCell."))).toBe(true);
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

describe("Krasavinsky public market front and clear annex",()=>{
 const core="kondratovo.57228051.",main=core+"105877242.outline0.",wing=core+"6987489530.outline0.";
 const vertices=(d:Survey,use:(part:string)=>boolean)=>d.model().meshes.flatMap(m=>(m.surfaces??[]).filter(s=>use(s.part)).flatMap(p=>
   Array.from({length:p.indexCount},(_,i)=>{const j=m.indices[p.firstIndex+i]!*3;return [m.positions[j]!,m.positions[j+1]!,m.positions[j+2]!] as const;})));
 const area=(a:ReturnType<typeof vertices>)=>a.reduce((s,p,i)=>{
   if(i%3)return s;
   const q=a[i+1]!,r=a[i+2]!;
   return s+Math.abs((q[0]-p[0])*(r[2]-p[2])-(q[2]-p[2])*(r[0]-p[0]))*.5;
 },0);
 it("retains all five original footprints and archive caps while raising the two actually observed faces",()=>{
   for(const lod of ["near","mid","far"] as const){
     const a=new Survey(lod),p=new Survey(lod),x=krasavinskyMarket.place(a,"archive"),y=krasavinskyMarket.place(p);
     expect(x).toMatchObject({sourceGroup:"57228051",archivedParts:5,archiveRoofMaxM:6,displayedRoofMaxM:6});
     expect(y).toMatchObject({sourceGroup:"57228051",archivedParts:5,archiveRoofMaxM:6});
     expect(y.displayedRoofMaxM).toBeCloseTo(10.83,4);
     for(const b of mall.parts){
       const key=core+b.id+".outline0.";
       const baseA=vertices(a,s=>s===key+"closedBase"),baseP=vertices(p,s=>s===key+"closedBase");
       expect(baseP).toEqual(baseA);
       const ar=vertices(a,s=>s===key+"roof");
       expect(ar.every(v=>v[1]===b.h)).toBe(true);
       if(key!==main&&key!==wing)expect(vertices(p,s=>s===key+"roof")).toEqual(ar);
     }
     const roof=vertices(p,s=>s===main+"foldedRoof");
     expect(area(roof)).toBeCloseTo(area(vertices(a,s=>s===main+"roof")),3);
     expect(Math.max(...roof.map(v=>v[1]))).toBeCloseTo(9.51,4);
     expect(Math.min(...roof.map(v=>v[1]))).toBeCloseTo(8.77,4);
     expect(vertices(p,s=>s===wing+"roof")[0]?.[1]).toBeCloseTo(8.56,4);
   }
 });
 it("places the trapezoid on the main wall and glazes only the annex's observed outer edges",()=>{
   for(const lod of ["near","mid","far"] as const){
     const d=new Survey(lod);krasavinskyMarket.place(d);
     const parts=d.model().meshes.flatMap(b=>b.surfaces??[]).map(s=>s.part);
     const crest=vertices(d,s=>s===main+"edge0.7.mainEntryTrapezoid");
     expect(Math.min(...crest.map(v=>v[1]))).toBeCloseTo(8.56,4);
     expect(Math.max(...crest.map(v=>v[1]))).toBeCloseTo(10.83,4);
     const panes=parts.filter(s=>s.includes(".glazedPavilionCell."));
     expect(panes.length).toBe(lod==="far"?24:48);
     expect(panes.every(s=>s.startsWith(wing+"edge0.2.")||s.startsWith(wing+"edge0.3."))).toBe(true);
     expect(parts.some(s=>s.startsWith(main)&&s.includes(".upperPortalLight."))).toBe(true);
     expect(parts.some(s=>s.includes(".eastRoseRetailBand"))&&parts.some(s=>s.includes(".westRedRetailBand"))).toBe(true);
   }
 });
});
