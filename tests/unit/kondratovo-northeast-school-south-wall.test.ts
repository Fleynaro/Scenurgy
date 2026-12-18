import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {house} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/1984739701";
import {observedSouthSchoolWing,schoolSouthBoundary,schoolSouthWitnesses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/1984739701-south";

function scan(lod:LOD="near",mode:"archive"|"panorama"="panorama"){
 const d=new Survey(lod),f=house.place(d,mode),g=d.model();
 const s=g.meshes.flatMap(m=>(m.surfaces??[]).map(r=>({...r,xyz:Array.from(m.indices.subarray(r.firstIndex,r.firstIndex+r.indexCount)).flatMap(i=>
   [m.positions[3*i]!,m.positions[3*i+1]!,m.positions[3*i+2]!]),
 })));
 return {f,s};
}
const south=(d:ReturnType<typeof scan>)=>d.s.filter(s=>s.part.includes(".w0.2.south"));
describe("observed paint and openings on the southwest school wing",()=>{
 it("takes its bounds from south edge 2 of the original 6m volume and keeps the archive view unchanged",()=>{
  const b=schoolSouthBoundary,part=house.source.parts[0]!,ring=part.polys[0]!.rings[0]!;
  expect(house.card.id).toBe("kondratovo-draft-"+b.id);
  expect(house.source.parts).toHaveLength(1);
  expect(part.h).toBe(b.height);
  expect(ring[b.edge]).toEqual([34678,8575]);
  expect(ring[(b.edge+1)%ring.length]).toEqual([27405,8575]);
  expect(new Set(schoolSouthWitnesses).size).toBe(4);
  expect(house.spec.secondaryStations).toHaveLength(4);
  const a=scan("near","archive"),v=scan();
  expect(south(a)).toHaveLength(0);
  expect(v.f.doors).toBe(a.f.doors);
  expect(v.s.filter(r=>r.part.endsWith(".roof"))).toEqual(a.s.filter(r=>r.part.endsWith(".roof")));
  expect(south(v).flatMap(r=>r.xyz.filter((_,i)=>i%3===0)).every(x=>x>=b.reviewed[0]-.0001&&x<=b.reviewed[1]+.0001)).toBe(true);
  expect(v.s.filter(r=>r.part.includes("south")).every(r=>r.part.includes(".w0.2."))).toBe(true);
  expect(v.s.some(r=>r.part.includes(".w0.0.northWestOrangeCourse"))).toBe(true);
  expect(v.s.some(r=>r.part.includes(".w0.3.westContinuousYellowBand"))).toBe(true);
 });
 it("keeps every geometric paint fragment within the reviewed field without layer overlaps",()=>{
  const b=schoolSouthBoundary;
  for(const list of [observedSouthSchoolWing.bands,observedSouthSchoolWing.farBands!] as const){
   const spans=list.filter(([tag])=>tag.startsWith("southMural."));
   expect(spans.length).toBeGreaterThan(20);
   for(const [i,a] of list.entries()){
    expect(b.east-a[3]*b.length).toBeGreaterThanOrEqual(b.reviewed[0]-.000001);
    expect(b.east-a[2]*b.length).toBeLessThanOrEqual(b.reviewed[1]+.000001);
    expect(a[5]).toBeLessThan(b.height);
    for(const c of list.slice(i+1)){
     const u=Math.min(a[3],c[3])-Math.max(a[2],c[2]),h=Math.min(a[5],c[5])-Math.max(a[4],c[4]);
     if(u>.0000001&&h>.0000001)throw Error(a[0]+" overlaps "+c[0]);
    }
   }
  }
  const near=south(scan()),far=south(scan("far"));
  expect(near.some(r=>r.part.includes("UpperWindow"))).toBe(true);
  expect(near.some(r=>r.part.includes("GroundWindow"))).toBe(true);
  expect(far.some(r=>r.part.includes("Mural.outer"))).toBe(true);
  expect(far.reduce((n,r)=>n+r.indexCount,0)).toBeLessThan(.78*near.reduce((n,r)=>n+r.indexCount,0));
 });
});
