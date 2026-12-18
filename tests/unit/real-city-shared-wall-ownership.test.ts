import {describe,expect,it} from "vitest";
import {Survey,type XYZ} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/karl-marx-6a.json";
import {drawHouse} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/house-drawing";
import {placeSixA} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-six-a";
import {sixANorthElevation} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/six-a-north-public";
import {sixARoofSurvey} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/vertical-survey";
import {visibleWallRects} from "../../asset-packs/real-cities/perm/kondratovo/construction/shared-facade-ownership";
import house22Source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/twenty-two.json";
import {houseTwentyTwo} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/twenty-two";
import {houseOneBTerraces} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/one-b-terraces";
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
 levels:(p:{height:number})=>Math.max(1,Math.round(p.height/3)),roofSurvey:sixARoofSurvey,publicElevation:sixANorthElevation};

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



describe("surveyed-house fixtures with shared source wall edges",()=>{
 const base="kondratovo.1580516314.",stem=(id:string,i:number)=>base+id+".wall.0."+i+".";
 const main=stem("105897835",25),cap=stem("6984291770",2);
 const metre=(p:number[])=>sourcePoint(house22Source.anchorTile[1]!,p[0]!/house22Source.units,p[1]!/house22Source.units,house22Source.anchorTile[0]!);
 const sourceWall=(p:string,i:number)=>{
  const ring=house22Source.parts.find(q=>q.id===p)!.rings[0]!,a=metre(ring[i]!),b=metre(ring[(i+1)%ring.length]!);
  return [a,b] as const;
 };
 const skin=(m:Model,f:string)=>subset(m,id=>id===f+"foot"||id===f+"field").flatMap(q=>q.vertices);
 for(const mode of modes)for(const lod of lods)it("22 "+mode+" / "+lod+" retains the real 3-metre upper wall and six entrance poses",()=>{
   const d=new Survey(lod),info=houseTwentyTwo.place(d,mode),model=d.model(),[a,b]=sourceWall("105897835",25);
   const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
   expect(physicalArea(skin(model,main))).toBeCloseTo(length*24,2);
   expect(physicalArea(skin(model,cap))).toBeCloseTo(length*3,2);
   const exposed=subset(model,id=>id.startsWith(cap)).flatMap(q=>q.vertices);
   expect(Math.min(...exposed.map(v=>v[1]))).toBeCloseTo(24,5);
   expect(Math.max(...exposed.map(v=>v[1]))).toBeCloseTo(27,5);
   expect(info).toMatchObject({anchoredDoors:6,sourceDoorAnchors:6,renderedRoofMaxM:27,sourceVolumes:7});
   for(const entry of house22Source.doors){
     const [a,b]=sourceWall(entry.part,entry.edge),p=metre(entry.point),dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),
      t=[dx/l,dz/l] as const,r=house22Source.parts.find(q=>q.id===entry.part)!.rings[0]!.map(metre),
      winding=Math.sign(r.reduce((s,q,i)=>{const k=r[(i+1)%r.length]!;return s+q[0]*k[1]-q[1]*k[0]},0)),
      n=[winding*t[1],-winding*t[0]] as const,u=(p[0]-a[0])*t[0]+(p[1]-a[1])*t[1],
      offset=Math.max(.04,(p[0]-a[0])*n[0]+(p[1]-a[1])*n[1])+.035;
     const f=subset(model,id=>id===stem(entry.part,entry.edge)+"entry."+entry.source[2]+".leaf").flatMap(q=>q.vertices);
     expect(f).toHaveLength(6);
     expect(f.reduce((s,v)=>s+v[0],0)/6).toBeCloseTo(a[0]+u*t[0]+offset*n[0],4);
     expect(f.reduce((s,v)=>s+v[2],0)/6).toBeCloseTo(a[1]+u*t[1]+offset*n[1],4);
   }
   // The repaired wall does not alter the archive geometry of any roof/its support.
   for(const part of house22Source.parts){
     const roof=subset(model,id=>id===base+part.id+".roof").flatMap(q=>q.vertices);
     const sourceVertices=part.rings.flat().map(metre);
     expect(roof).toHaveLength(part.roof.length);
     expect(roof.every(v=>v[1]===part.height&&sourceVertices.some(w=>Math.hypot(w[0]-v[0],w[1]-v[2])<.00003))).toBe(true);
   }
 });
 it("1Б's five matching plan edges are not doubled walls: all five attic caps start at 30 m",()=>{
  for(const lod of lods){
   const d=new Survey(lod);houseOneBTerraces.place(d,"panorama");const model=d.model();
   for(const [part,edge] of [["6988127050",0],["6988125740",1],["6988126900",0],["6988127130",1],["6988125900",1]] as const){
    const mesh=skin(model,"kondratovo.57228551."+part+".wall.0."+edge+".");
    expect(mesh.length).toBeGreaterThan(0); // a real exposed volume, not an erased cap
    expect(Math.min(...mesh.map(v=>v[1]))).toBeCloseTo(30,5);
    expect(Math.max(...mesh.map(v=>v[1]))).toBeCloseTo(33,5);
   }
  }
 });
});
