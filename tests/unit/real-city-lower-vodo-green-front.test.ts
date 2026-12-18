import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawLowerVodoprovodnayaGreenFront as draw,lowerVodoprovodnayaGreenFrontCards as cards,lowerVodoprovodnayaGreenFrontEvidence as geo,lowerVodoprovodnayaGreenFrontBounds as bounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-vodoprovodnaya-green-front";
import silver from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-vodoprovodnaya-green-front/g6985986710.source.json";
import low from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-vodoprovodnaya-green-front/g1580376184.source.json";
const mesh=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>({name:r.part,
 p:Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>[m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!] as const)})));
describe("lower Vodoprovodnaya green frontage",()=>{
 it("preserves both contours and heights in one owning cell and leaves the archive fallback unchanged",()=>{
  expect(new Set(cards.map(t=>t.id)).size).toBe(2); expect(bounds["x6-z4"]).toBeDefined();
  const actual=new Survey("near"),archive=new Survey("near");
  expect(draw(actual,"x5-z4")).toBe(2);draw(archive,"x5-z4",true,false);
  const a=mesh(actual),b=mesh(archive);
  for(const src of [silver,low]){
   const ridges=a.filter(q=>q.name.includes("."+src.id+".")&&/\.(foldedRoof|roof)$/.test(q.name)).flatMap(q=>q.p);
   expect(Math.max(...ridges.map(v=>v[1]))).toBe(3);
   const archiveRoof=b.filter(q=>q.name.includes("."+src.id+".")&&q.name.endsWith(".roof")).flatMap(q=>q.p);
   expect(new Set(archiveRoof.map(([x,,z])=>String([Math.round(x*100),Math.round(z*100)])))).toEqual(new Set(src.parts[0]!.polys[0]!.rings[0]!.map(String)));
   expect(archiveRoof.every(v=>v[1]===3)).toBe(true);
  }
  expect(a.some(q=>q.name.endsWith(".foldedRoof"))).toBe(true);
  expect(mesh(new Survey("near"))).toHaveLength(0);
  expect(draw(new Survey("near"),"x6-z4")).toBe(0);
 });
 it("keeps the existing footway clear of the territory-specific turf",()=>{
  const s=new Survey("near");draw(s);
  const pieces=mesh(s),{a,b,widthM}=geo.footway;
  const dx=b[0]-a[0],dz=b[1]-a[1],lim=Math.hypot(dx,dz);
  const offset=(x:number,z:number)=>((x-a[0])*dz-(z-a[1])*dx)/lim;
  const green=pieces.filter(p=>p.name.includes(".turf")||p.name.includes(".soil")).flatMap(p=>p.p);
  expect(green.length).toBeGreaterThan(30);
  expect(Math.min(...green.map(([x,,z])=>offset(x,z)))).toBeGreaterThan(widthM/2+.33);
  for(let i=0;i<2;i++){
   const [x,z]=geo.tallTrees.positions[i]!.at;
   const every=pieces.filter(p=>p.name.includes(".poplar"+i+".trunk")).flatMap(p=>p.p);
   expect(every.some(([a,y,b])=>Math.hypot(a-x,b-z)<.19&&y<.025)).toBe(true);
  }
  const asphalt=pieces.filter(p=>p.name.endsWith("approach.11247164")).flatMap(p=>p.p);
  const [x,z]=geo.mouth.first;
  expect(asphalt.some(([p,,q])=>Math.abs(Math.hypot(x-p,z-q)-geo.mouth.widthM/2)<.00015)).toBe(true);
 });
 it("has cheaper transparent-canopy geometry in Mid and Far while retaining both trees",()=>{
  const results=[];
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);draw(s);
   expect(mesh(s).filter(q=>q.name.includes(".poplar")&&q.name.endsWith(".trunk"))).toHaveLength(2);
   results.push(s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0));
  }
  expect(results[0]).toBeGreaterThan(results[1]!);expect(results[1]).toBeGreaterThan(results[2]!);
 });
});
