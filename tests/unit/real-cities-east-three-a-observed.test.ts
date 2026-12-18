import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {houseEastThreeA} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/east-three-a";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/east-three-a.json";
import {threeAApproaches,threeACourtyardGarden}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/east-three-a-front";

const lods=["near","mid","far"] as const;
const base="kondratovo.105898418";
const headings=(surveys:readonly string[],needle:string,end="")=>new Set(surveys.filter(n=>n.includes(needle)&&n.endsWith(end))).size;
function draw(lod:typeof lods[number],mode:"panorama"|"archive"="panorama"){
  const s=new Survey(lod),f=houseEastThreeA.place(s,mode),meshes=s.model().meshes,
    tags=meshes.flatMap(m=>(m.surfaces??[]).map(r=>String(r.part)));
  const vertices=(part:string)=>meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part===part)
    .flatMap(r=>Array.from({length:r.indexCount},(_,i)=>{
      const v=m.indices[i+r.firstIndex]!*3;return [m.positions[v]!,m.positions[v+1]!,m.positions[v+2]!] as const;
    })));
  return {f,meshes,tags,vertices,triangles:meshes.reduce((acc,m)=>acc+m.indices.length/3,0)};
}
function lineDistance(x:number,z:number,a:readonly [number,number],b:readonly [number,number]){
  const i=a[0]/100,j=a[1]/100,u=b[0]/100-i,v=b[1]/100-j;
  const t=Math.max(0,Math.min(1,((x-i)*u+(z-j)*v)/(u*u+v*v)));
  return Math.hypot(x-i-u*t,z-j-v*t);
}
describe("Kondratovo No. 3A surveyed facade and public approaches",()=>{
 it.each(lods)("preserves the original ground polygon and leaves; separately displays the observed height on %s",lod=>{
   const live=draw(lod),old=draw(lod,"archive");
   expect(live.f.anchoredDoors).toBe(2);
   expect(old.f.anchoredDoors).toBe(2);
   expect(live.f.archiveRoofMaxM).toBe(15);
   expect(live.f.renderedRoofMaxM).toBe(19.3);
   expect(old.f.renderedRoofMaxM).toBe(15);
   const name=base+".105898418",baseVertices=live.vertices(name+".base");
   expect(baseVertices).toEqual(old.vertices(name+".base"));
   expect(baseVertices).toHaveLength(source.parts[0]!.roof.length);
   const sky=live.vertices(name+".roof"),archive=old.vertices(name+".roof");
   expect(sky.map(([x,,z])=>[x,z])).toEqual(archive.map(([x,,z])=>[x,z]));
   expect(sky.every(([,y])=>Math.abs(y-19.3)<.00001)).toBe(true);
   for(const door of source.doors){
     const key=name+".wall.0."+door.edge+".entry."+door.source[2]+".leaf";
     expect(live.vertices(key)).toEqual(old.vertices(key));
     expect(live.vertices(key)).toHaveLength(6);
   }
 });
 it.each(lods)("creates three separated balcony pods and preserves the two walk openings on %s",lod=>{
  const d=draw(lod);
  expect(headings(d.tags,".threeAGallery.",".apron")).toBe(13);
  expect(headings(d.tags,".threeAStairLight.",".pane.0")).toBe(8);
  expect(headings(d.tags,".porchHood")).toBe(2);
  expect(headings(d.tags,".wall.0.37.threeAGallery.")).toBe(0);
  expect(headings(d.tags,".court.porchWalk.")).toBe(2);
  expect(headings(d.tags,".bedPicket.")).toBe(lod==="near"?43:lod==="mid"?17:0);
  expect(d.tags.some(p=>p.endsWith(".bed"))).toBe(true);
 });
 it("fits each approach cap to the end of its untouched native path, with no garden overlap on the courtyard lane",()=>{
  const d=draw("near"),src=areaTiles.find(t=>t.key==="15/21491/9903")!.streets;
  for(const a of threeAApproaches){
    const line=src.find(f=>f.id===a.walk)?.lines?.[0];
    const rawEnd=line?.find(([x,z])=>x===Math.round(a.end[0]*100)&&z===Math.round(a.end[1]*100));
    expect(rawEnd).toBeDefined();
    const [ex,ez]=a.end,dx=a.next[0]-ex,dz=a.next[1]-ez,l=Math.hypot(dx,dz);
    const v=d.vertices(base+".court.porchWalk."+a.walk);
    for(const s of [-1,1])expect(v.some(([x,y,z])=>
      Math.hypot(x-ex-s*dz*.8/l,z-ez+s*dx*.8/l)<.00006&&Math.abs(y-.052)<.00001)).toBe(true);
  }
  const lines=src.find(f=>f.id==="14816743")!.lines!;
  for(const [x,z] of threeACourtyardGarden)expect(Math.min(...lines.flatMap(line=>line.slice(1).map((b,j)=>
    lineDistance(x,z,line[j]!,b))))).toBeGreaterThan(2.40);
 });
 it("stays below the previous owner's Far budget and leaves authored grounds out of Archive comparison",async()=>{
  const near=draw("near"),mid=draw("mid"),far=draw("far");
  expect(near.triangles).toBeGreaterThan(mid.triangles);
  expect(mid.triangles).toBeGreaterThan(far.triangles);
  expect(far.triangles).toBeLessThan(754);
  const a=await houseEastThreeA.card.build({lod:"near",heightMode:"archive"});
  const p=await houseEastThreeA.card.build({lod:"near",heightMode:"panorama"});
  expect(a.facts?.renderedRoofMaxM).toBe(15);
  expect(p.facts?.renderedRoofMaxM).toBe(19.3);
  const tags=(m:typeof a)=>m.meshes.flatMap(x=>x.surfaces?.map(s=>String(s.part))??[]);
  expect(headings(tags(a),".court.")).toBe(0);
  expect(headings(tags(p),".court.porchWalk.")).toBe(2);
 });
});
