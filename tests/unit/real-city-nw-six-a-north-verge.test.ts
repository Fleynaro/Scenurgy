import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSixANorthVerge,vergeEvidence as ev,vergeTrunks,vergeBands} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/north-six-a-verge/index";
import native from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x-1-z-1.json";
import type {AreaTile,CM,Shape} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import {geoPoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {solveParkingCentre,type PublicStreetView} from "../../asset-packs/real-cities/perm/kondratovo/construction/parking-observation";
const tiles=native.tiles as unknown as AreaTile[],t=tiles.find(a=>a.key===ev.tile)!;
const inRing=(p:readonly[number,number],r:readonly CM[])=>{let inside=false;
 for(let i=0,k=r.length-1;i<r.length;k=i++){const a=r[i]!,b=r[k]!;
  if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 }return inside;};
const inPoly=(p:readonly[number,number],v:Shape)=>inRing(p,v.rings[0]!)&&!v.rings.slice(1).some(r=>inRing(p,r));
const dist=(p:readonly[number,number],a:CM,b:CM)=>{
 const x=p[0]-a[0]/100,z=p[1]-a[1]/100,dx=(b[0]-a[0])/100,dz=(b[1]-a[1])/100,l=dx*dx+dz*dz;
 const u=Math.min(1,Math.max(0,l?(x*dx+z*dz)/l:0));return Math.hypot(x-u*dx,z-u*dz);};
describe("north planting at Karl Marx 6A",()=>{
 it("ties every visible stem to existing grass, keeping its base and full radius outside the public carriageway, footpath and house",()=>{
  expect(new Set(ev.observations).size).toBe(4);
  expect(vergeTrunks.filter(v=>v.pair)).toHaveLength(3);
  for(const v of vergeTrunks){
   const k=vergeBands.find(b=>b.key===v.band)!;expect(k).toBeDefined();
   const [x,z]=v.at,cm=[x*100,z*100]as const;
   const sourceGrass=t.streets.filter(a=>a.id===k.lawn&&a.kind==="green");expect(sourceGrass.length).toBeGreaterThan(0);
   expect(sourceGrass.flatMap(g=>g.polys??[]).some(a=>inPoly(cm,a))).toBe(true);
   for(const a of t.streets.filter(a=>a.kind==="walk"||a.kind==="road"))for(const path of a.lines??[])
    for(let i=1;i<path.length;i++)expect(dist(v.at,path[i-1]!,path[i]!)).toBeGreaterThan((a.kind==="walk"?.8:2.1)+v.radius+.08);
   const outlines=tiles.flatMap(q=>q.buildings).filter(b=>b.id===ev.sourceHouse).flatMap(b=>b.parts).flatMap(b=>b.polys);
   expect(outlines.length).toBeGreaterThan(0);for(const q of outlines)expect(inPoly(cm,q)).toBe(false);
  }
  expect(vergeBands.some(p=>p.tone==="warm")).toBe(true);
 });
 it("reproduces the three opposed-view stem coordinates independently from the cited streetside rays",()=>{
  const C:PublicStreetView={station:ev.observations[2],at:geoPoint(56.102199,57.977507),yaw:122,pitch:-1,hfov:83},
   D:PublicStreetView={station:ev.observations[3],at:geoPoint(56.102728,57.977489),yaw:253,pitch:0,hfov:66};
  const rays=[[324,203,278,220],[292,196,238,228],[279,193,167,241]] as const,visible=vergeTrunks.filter(v=>v.pair);
  const sight=(view:PublicStreetView,px:number,py:number)=>({view,px:(px+.5)*784/620-.5,py:239.5+(py-164.5)*784/620});
  for(const [i,[cx,cy,dx,dy]] of rays.entries()){
   const fit=solveParkingCentre([sight(C,cx,cy),sight(D,dx,dy)]),[x,z]=visible[i]!.at;
   expect(Math.hypot(fit.position[0]-x,fit.position[2]-z)).toBeLessThan(.025);
   expect(fit.angularSeparationDeg).toBeGreaterThan(35);
   expect(fit.crossViewResidualM).toBe(null); // exactly two rays do not measure independent real-world accuracy
  }
 });
 it("only loads its once-owned street cell, reduces triangles through all three LODs, plants the trunks into the actual grass and emits no ground or vehicles",()=>{
  const counts:number[]=[];
  for(const lod of ["near","mid","far"]as const){
   const s=new Survey(lod),n=drawSixANorthVerge(s,tiles,ev.cell);expect(n).toEqual({bands:7,stems:8});
   const m=s.model();counts.push(m.meshes.reduce((a,b)=>a+b.indices.length/3,0));
   const parts=m.meshes.flatMap(x=>x.surfaces??[]);expect(parts.every(r=>r.part.includes("northVerge."))).toBe(true);
   expect(m.meshes.every(x=>x.stock==="broadleaf"||x.stock==="timber")).toBe(true);
   const stem=m.meshes.find(q=>q.stock==="timber")!;const low=Math.min(...stem.positions.filter((_,i)=>i%3===1));
   expect(low).toBeLessThanOrEqual(.004);expect(low).toBeGreaterThan(-.035);
   const top=Math.max(...m.meshes.flatMap(q=>Array.from(q.positions.filter((_,i)=>i%3===1))));
   expect(top).toBeGreaterThan(5.5);expect(top).toBeLessThan(8);
   for(const id of ["x-2-z-1","x-1-z0","x-2-z0"]){const absent=new Survey(lod);expect(drawSixANorthVerge(absent,tiles,id).bands).toBe(0);expect(absent.model().meshes).toHaveLength(0);}
   const without=t.streets.filter(a=>a.id!==ev.sourceRoad);expect(drawSixANorthVerge(new Survey(lod),[{...t,streets:without}],ev.cell).bands).toBe(0);
  }
  expect(counts[0]!).toBeGreaterThan(counts[1]!);expect(counts[1]!).toBeGreaterThan(counts[2]!);expect(counts[0]!).toBeLessThan(20000);
  console.log("6A public north planting: Near/Mid/Far triangles",counts);
 });
});
