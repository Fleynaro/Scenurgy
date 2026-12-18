import {describe,expect,it} from "vitest";
import {Survey,type XYZ} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/karl-marx-6a.json";
import {drawHouse} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/house-drawing";
import {placeSixA} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-six-a";
import {sixARoofSurvey} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/vertical-survey";
import {visibleWallRects} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/shared-facade-ownership";
type Model=ReturnType<Survey["model"]>;
const prefix="karlmarx6a.";
const lods=["near","mid","far"] as const,modes=["archive","panorama"] as const;
const segments=[
 {primary:"105877677",pi:10,secondary:"6985965830",si:3},
 {primary:"105877677",pi:14,secondary:"6985965860",si:4},
] as const;
const face=(p:string,i:number)=>prefix+p+".facade.0."+i+".";
const subset=(model:Model,select:(id:string)=>boolean)=>model.meshes.flatMap(m=>(m.surfaces??[])
 .filter(r=>select(r.part)).map(r=>({part:r.part,material:m.material,vertices:Array.from({length:r.indexCount},(_,i)=>{
  const a=m.indices[r.firstIndex+i]!*3;
  return [m.positions[a]!,m.positions[a+1]!,m.positions[a+2]!] as XYZ;
 })}))).sort((a,b)=>a.part.localeCompare(b.part));
const physicalArea=(vertices:readonly XYZ[])=>vertices.reduce((area,a,i)=>{
 if(i%3!==0)return area;
 const b=vertices[i+1]!,c=vertices[i+2]!,
  x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2];
 return area+Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)/2;
},0);
const wall=(part:string,edge:number)=>(id:string)=>id===face(part,edge)+"wall"||id===face(part,edge)+"plinth";
const sourceWidth=(part:string,edge:number)=>{
 const ring=source.parts.find(p=>p.id===part)!.rings[0]!,
  EN=(v:number[])=>sourcePoint(source.anchorTile[1]!,v[0]!/source.units,v[1]!/source.units,source.anchorTile[0]!),
  a=EN(ring[edge]!),b=EN(ring[(edge+1)%ring.length]!);
 return Math.hypot(a[0]-b[0],a[1]-b[1]);
};
const old={key:"karlmarx6a",style:"ochre" as const,
 levels:(p:{height:number})=>Math.max(1,Math.round(p.height/3)),roofSurvey:sixARoofSurvey};

describe("Kondratovo 6А shared survey walls have one exterior surface at every LOD",()=>{
 for(const mode of modes)for(const lod of lods)it(mode+" / "+lod+" keeps the exposed part without double-painted facade",()=>{
   const before=new Survey(lod),after=new Survey(lod);drawHouse(before,source,old,false,mode);placeSixA(after,mode);
   const raw=before.model(),fixed=after.model(),primaryHeight=mode==="archive"?21:27,capHeight=24;
   for(const {primary,pi,secondary,si} of segments){
    const w=sourceWidth(primary,pi),p=wall(primary,pi),s=wall(secondary,si),both=(id:string)=>p(id)||s(id);
    expect(w).toBeCloseTo(sourceWidth(secondary,si),6);
    const rawArea=physicalArea(subset(raw,both).flatMap(f=>f.vertices)),fixedArea=physicalArea(subset(fixed,both).flatMap(f=>f.vertices));
    expect(rawArea-fixedArea).toBeCloseTo(w*Math.min(primaryHeight,capHeight),2);
    expect(fixedArea).toBeCloseTo(w*Math.max(primaryHeight,capHeight),2);
    const remaining=subset(fixed,id=>id.startsWith(face(secondary,si))).flatMap(f=>f.vertices);
    if(mode==="archive"){
       expect(remaining.length).toBeGreaterThan(0);
       expect(Math.min(...remaining.map(f=>f[1]))).toBeCloseTo(primaryHeight,5);
    }else expect(remaining).toHaveLength(0);
   }
   // Every physically distinct roof, actual entrance and other facade stays byte-for-byte as built in this mode.
   const unrelated=(id:string)=>!segments.some(q=>id.startsWith(face(q.secondary,q.si)));
   expect(subset(fixed,unrelated)).toEqual(subset(raw,unrelated));
 });
 it("keeps an exposed adjoining segment and the top, never a slab across the visible gap",()=>{
  expect(visibleWallRects([0,12,0,8],[{lo:2,hi:5,top:3},{lo:7,hi:10,top:8}])).toEqual(
    [[0,2,0,8],[2,5,3,8],[5,7,0,8],[10,12,0,8]]);
 });
});
