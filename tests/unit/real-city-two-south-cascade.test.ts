import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {houseTwoRedBaseEast} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/two-red-base-east";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/two-red-base-east.json";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";

type Mode="archive"|"panorama";
const draw=(lod:LOD,mode:Mode="panorama")=>{
 const survey=new Survey(lod),facts=houseTwoRedBaseEast.place(survey,mode),meshes=survey.model().meshes;
 return {facts,meshes,ids:meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part))};
};
const outline=source.parts[0]!.rings[0]!.map(p=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!));
const root="kondratovo.105885168.";
function points(m:ReturnType<typeof draw>,prefix:string){
 return m.meshes.flatMap(v=>(v.surfaces??[]).filter(s=>s.part.startsWith(prefix)).flatMap(s=>
   Array.from({length:s.indexCount},(_,i)=>{const a=v.indices[s.firstIndex+i]!*3;return [v.positions[a]!,v.positions[a+1]!,v.positions[a+2]!] as const;})));
}

describe("Kondratovo 105885168 south cascade",()=>{
 it.each(["near","mid","far"] as const)("keeps verified stepped pigment and distinct exposed/closed loggias at %s",lod=>{
  const m=draw(lod);
  expect(m.facts.facadeObservations).toBe(9);
  for(const edge of [107,109,111,113,115,116])
    expect(m.ids).toContain(root+"105885168.wall.0."+edge+".warmRedLowerField");
  for(const [edge,indices] of [[107,[0,2]],[111,[1,0,2]],[115,[]]] as const){
    const pre=root+"105885168.wall.0."+edge+".southBank.";
    const open=lod==="far"?m.ids.filter(x=>x.startsWith(pre)&&x.endsWith(".pane")).filter(x=>m.meshes.some(b=>b.material==="real-cities:shopCharcoal"&&b.surfaces?.some(y=>y.part===x))):
    m.ids.filter(x=>x.startsWith(pre)&&x.endsWith(".recess"));
    expect(open).toHaveLength(indices.length);
    if(lod!=="far"){
      const stack=root+"southCascade."+edge+".stack.";
      expect(m.ids.some(x=>x.startsWith(stack)&&x.endsWith(".openFloor"))).toBe(indices.length>0);
      expect(m.ids.some(x=>x.startsWith(stack)&&x.includes(".glass."))).toBe(true);
    }
  }
  expect(m.ids.filter(x=>x.startsWith(root+"105885168.wall.0.116.southSetRoom"))).toHaveLength(0);
  expect(m.ids).toContain(root+"105885168.wall.0.116.higherRedPiers.0");
 });
 it.each(["near","mid"] as const)("attaches rounded returns to the archived wall and guard posts to the roof at %s",lod=>{
   const m=draw(lod);
   for(const e of [107,111,115]){
     const a=outline[e]!,b=outline[e+1]!,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
     const verts=points(m,root+"southCascade."+e+".");
     const depth=verts.map(p=>((p[2]-a[1])*dx-(p[0]-a[0])*dz)/l);
     expect(Math.min(...depth)).toBeCloseTo(-.01,4);
     expect(Math.max(...depth)).toBeGreaterThan(.28);
   }
   for(const edge of [107,111,115,116]){
     const rail=points(m,root+"southRoofRail."+edge+".post.");
     expect(Math.min(...rail.map(x=>x[1]))).toBeCloseTo(14.978,4);
     expect(Math.max(...rail.map(x=>x[1]))).toBeCloseTo(15.66,4);
   }
 });
 it.each(["near","mid","far"] as const)("does not change source roof, foundation, or eight ground accesses in %s",lod=>{
   const a=draw(lod,"archive"),b=draw(lod);
   const id=root+"105885168.";
   for(const area of ["base","roof"])expect(points(a,id+area)).toEqual(points(b,id+area));
   expect(b.facts.renderedRoofMaxM).toBe(15);
   expect(b.facts.anchoredDoors).toBe(8);
   expect(b.ids.filter(s=>s.endsWith(".leaf")).sort()).toEqual(source.doors.map(x=>id+"wall.0."+x.edge+".entry."+x.source[2]+".leaf").sort());
 });
});
