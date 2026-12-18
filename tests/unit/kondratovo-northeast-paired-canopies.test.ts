import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {house as green,greenCanopy} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/4353382956";
import {house as orange,orangeCanopy} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/4353383166";
import {northeastLoads} from "../../asset-packs/real-cities/perm/kondratovo/rough-ne";

function build(owner:typeof green,lod:LOD="near",mode:"panorama"|"archive"="panorama"){
 const d=new Survey(lod),facts=owner.place(d,mode);
 return {facts,surfaces:d.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>({
  ...r,ink:m.material,points:Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>
   [m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!] as const),
 })))};
}
const cases=[[green,greenCanopy],[orange,orangeCanopy]] as const;
const roof=(m:ReturnType<typeof build>)=>m.surfaces.filter(x=>/\.(roof|foldedRoof)$/.test(x.part)).flatMap(x=>x.points);
const xy=(m:ReturnType<typeof build>)=>roof(m).map(v=>[v[0],v[2]].join(",")).sort();

describe("paired independently observed public canopy fronts",()=>{
 it("continues to resolve both original ids and preserves the exact roof plan/maximum in both modes",async()=>{
  for(const [owner,r] of cases){
   expect(owner.card.id).toBe("kondratovo-draft-"+r.id);
   expect(await northeastLoads[r.id]!()).toBe(owner.place);
   expect(new Set(r.witnesses).size).toBe(3);
   expect(owner.source.parts[0]!.h).toBe(3);
   for(const lod of ["near","mid","far"] as const){
    const archived=build(owner,lod,"archive"),actual=build(owner,lod);
    expect(xy(actual)).toEqual(xy(archived));
    expect(Math.max(...roof(actual).map(p=>p[1]))).toBe(3);
    expect(Math.min(...roof(actual).map(p=>p[1]))).toBeCloseTo(3-r.fall,5);
    expect(roof(archived).every(p=>p[1]===3)).toBe(true);
    expect(archived.surfaces.some(s=>s.part.includes("shelterPost"))).toBe(false);
    expect(actual.facts).toEqual({windows:0,doors:0,unknown:0});
   }
  }
 });
 it("provides an actual opening above each matched screen, and keeps unknown walls neutral",()=>{
  for(const [owner,r] of cases){
   const actual=build(owner),ring=owner.source.parts[0]!.polys[0]!.rings[0]!;
   for(const [e,p] of ring.entries()){
    const shades=actual.surfaces.filter(s=>s.part.includes(".edge0."+e+"."));
    const match=r.sides.find(f=>f.edge===e);
    if(!match)expect(shades.filter(s=>s.part.includes("shelterBoard")).every(s=>s.ink==="real-cities:panelConcrete")).toBe(true);
    const [x,z]=p,[q,b]=ring[(e+1)%ring.length]!,len=Math.hypot(q-x,b-z),tx=(q-x)/len,tz=(b-z)/len;
    const u=len/100*.37,observedGapY=((match?.screenTop??1.72)+(3-r.fall))*.5;
    const blockers=shades.filter(s=>{
     const along=s.points.map(v=>(v[0]-x/100)*tx+(v[2]-z/100)*tz),y=s.points.map(v=>v[1]);
     return Math.min(...along)<u&&Math.max(...along)>u&&Math.min(...y)<observedGapY&&Math.max(...y)>observedGapY;
    });
    expect(blockers).toHaveLength(0);
    expect(shades.some(s=>s.part.includes("shelterBoard"))).toBe(true);
    for(const post of shades.filter(s=>s.part.includes("shelterPost"))){
     const y=post.points.map(v=>v[1]);
     expect(Math.min(...y)).toBeCloseTo(0,5);
     expect(Math.max(...y)).toBeGreaterThan(2.56);
    }
   }
  }
 });
 it("keeps the common open silhouette with fewer near-only supports at Far",()=>{
  for(const [owner] of cases){
   const n=build(owner),f=build(owner,"far"),supports=(m:ReturnType<typeof build>)=>m.surfaces
    .filter(r=>r.part.includes("shelterPost")).reduce((x,r)=>x+r.indexCount,0);
   expect(supports(n)).toBeGreaterThan(supports(f));
   expect(supports(f)).toBeGreaterThan(0);
   expect(xy(n)).toEqual(xy(f));
   expect(f.surfaces.some(s=>s.part.endsWith(".sunshadeRail"))).toBe(true);
   expect(n.surfaces.some(s=>/playable|entryAnchor|door|people|car\./i.test(s.part))).toBe(false);
  }
 });
});
