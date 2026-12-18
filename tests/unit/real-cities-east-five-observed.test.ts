import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {houseEastFive} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/east-five";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/east-five.json";

const lods=["near","mid","far"] as const;
const base="kondratovo.105875239",body=base+".105875239";
const ring=source.parts[0]!.rings[0]!.map(([x,z])=>sourcePoint(source.anchorTile[1]!,x!/source.units,z!/source.units,source.anchorTile[0]!));
const counts=(tags:readonly string[],needle:string,end="")=>new Set(tags.filter(n=>n.includes(needle)&&n.endsWith(end))).size;
function draw(lod:typeof lods[number],mode:"panorama"|"archive"="panorama"){
  const s=new Survey(lod),f=houseEastFive.place(s,mode),meshes=s.model().meshes,
    tags=meshes.flatMap(m=>(m.surfaces??[]).map(r=>String(r.part)));
  const vertices=(part:string)=>meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part===part)
    .flatMap(r=>Array.from({length:r.indexCount},(_,i)=>{
      const v=m.indices[i+r.firstIndex]!*3;return [m.positions[v]!,m.positions[v+1]!,m.positions[v+2]!] as const;
    })));
  return {f,meshes,tags,vertices,triangles:meshes.reduce((acc,m)=>acc+m.indices.length/3,0)};
}
function frame(d:ReturnType<typeof draw>,e:number,tag:string){
   const [a,b]=[ring[e]!,ring[e+1]!],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
   const t=[(b[0]-a[0])/length,(b[1]-a[1])/length] as const;
   const v=d.vertices(base+".arch.wall"+e+"."+tag);
   return {
     u:v.map(([x,,z])=>(x-a[0])*t[0]+(z-a[1])*t[1]),
     n:v.map(([x,,z])=>-(x-a[0])*t[1]+(z-a[1])*t[0]),
     y:v.map(([,y])=>y),
   };
}
describe("Kondratovo No. 5 outer and courtyard elevations",()=>{
 it.each(lods)("preserves 123 source edges, 15m roof and seven exact mapped door anchors on %s",lod=>{
  const d=draw(lod),old=draw(lod,"archive");
  expect(ring).toHaveLength(123);
  expect(d.f.archiveRoofMaxM).toBe(15);
  expect(d.f.renderedRoofMaxM).toBe(15);
  expect(d.f.anchoredDoors).toBe(7);
  for(const key of ["base","roof"])expect(d.vertices(body+"."+key)).toEqual(old.vertices(body+"."+key));
  for(const door of source.doors){
    const tag=body+".wall.0."+door.edge+".entry."+door.source[2]+".leaf";
    expect(d.vertices(tag)).toEqual(old.vertices(tag));
    expect(d.vertices(tag)).toHaveLength(6);
  }
  expect(counts(d.tags,".fivePorchFascia")).toBe(4);
  expect(counts(d.tags,".wall.0.79.fiveEndWindow.",".pane.0")).toBe(10);
 });
 it.each(lods)("keeps two long galleries and the shorter low east ribbons coherent on %s",lod=>{
   const d=draw(lod);
   for(const e of [52,87])expect(counts(d.tags,".arch.wall"+e+".gallery",".apron")).toBe(4);
   const upper=frame(d,87,"gallery4.apron"),lower=frame(d,87,"gallery1.apron");
   expect(Math.min(...upper.u)).toBeCloseTo(.47,3);
   expect(Math.min(...lower.u)).toBeGreaterThan(9);
   expect(Math.min(...lower.u)).toBeLessThan(9.5);
   expect(Math.max(...upper.u)).toBeCloseTo(Math.max(...lower.u),4);
   const courtyard=frame(d,52,"gallery3.apron");
   expect(Math.max(...courtyard.n)).toBeCloseTo(lod==="far"?.11:.78,4);
   if(lod!=="far"){
     const soffit=frame(d,52,"gallery3.soffit");
     expect(Math.min(...soffit.n)).toBeCloseTo(0,4); // no floating balcony slab
     expect(Math.max(...soffit.n)).toBeCloseTo(.78,4);
     expect(new Set(courtyard.n.map(t=>t.toFixed(2))).size).toBeGreaterThan(3);
     expect(Math.max(...frame(d,52,"gallery4.coping").y)).toBeLessThan(15);
   }
 });
 it("scopes the porch, short bays and attic relief to the photographed elevations and cuts detail at distance",async()=>{
    const near=draw("near"),mid=draw("mid"),far=draw("far");
    expect(counts(near.tags,".arch.wall76.crown",".diagonal")).toBeGreaterThan(0);
    expect(counts(near.tags,".arch.wall87.crown",".diagonal")).toBeGreaterThan(0);
    expect(counts(near.tags,".arch.wall106.crown")).toBe(0);
    expect(counts(near.tags,".arch.wall5.crown")).toBe(0);
    expect(counts(far.tags,".crown")).toBe(0);
    expect(counts(far.tags,".arch.wall87.gallery",".rail")).toBe(4);
    expect(near.triangles).toBeGreaterThan(mid.triangles);
    expect(mid.triangles).toBeGreaterThan(far.triangles);
    expect(far.triangles).toBeLessThan(2452);
    const peach=near.meshes.find(m=>m.material==="real-cities:kondratovoFivePeach");
    expect(peach?.surfaces?.map(r=>r.part).every(t=>t.startsWith(body)&&t.endsWith(".fiveCourtField"))).toBe(true);
    const unreviewed=draw("near","archive");expect(counts(unreviewed.tags,base+".arch.")).toBe(0);
    const scene=await houseEastFive.card.build({lod:"near"});
    expect(scene.facts?.sourceGroup).toBe("105875239");
    expect(scene.meshes.reduce((t,m)=>t+m.indices.length/3,0)).toBe(near.triangles);
 });
});
