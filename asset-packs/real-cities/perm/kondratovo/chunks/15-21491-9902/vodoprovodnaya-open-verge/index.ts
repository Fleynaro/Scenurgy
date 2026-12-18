import {Survey,type XZ,type XYZ} from "../../../../../construction/observed-model";
import {zincGableOnOpenVerge} from "./g6985986800";
import {darkOpenVergeRow} from "./g6985985830";
import source from "./source.json";

export const vodOpenVergeSource=source;
export const vodOpenVergeOwners=[zincGableOnOpenVerge,darkOpenVergeRow] as const;
export const vodOpenVergeCards=[zincGableOnOpenVerge.card,darkOpenVergeRow.card] as const;

// Photo-paired bearings on approach to the public sidewalk. Height and wires
// are visual approximations, not source utility layers or navigation objects.
export const vodOpenVergeSupports=[
 {p:[570.63,428.74],height:8.2,refs:["1408462601_648953289_23_1758789059","1408464868_648950864_23_1758789056"]},
 {p:[583.56,444.91],height:7.6,refs:["1408464868_648950864_23_1758789056","1408467003_648948629_23_1758789053"]},
] as const;
type Bounds=[number,number,number,number];
const bounds:Record<string,Bounds>={"x6-z4":[573.77,400.72,630.32,461.12]};
const cell=([x,z]:XZ)=>"x"+Math.floor(x/96)+"-z"+Math.floor(z/96);
const xyz=([x,z]:XZ,y:number):XYZ=>[x,y,z];
const point=(p:number[]):XZ=>[p[0]!/1000,p[1]!/1000];
const surfaces:Readonly<Record<string,number[][][]>>=source.triangles;
function bound(id:string,[x,z]:XZ,pad=0){
 const o=bounds[id]??[Infinity,Infinity,-Infinity,-Infinity];
 bounds[id]=[Math.min(o[0],x-pad),Math.min(o[1],z-pad),Math.max(o[2],x+pad),Math.max(o[3],z+pad)];
}
for(const [id,tris] of Object.entries(surfaces))for(const tri of tris)for(const p of tri)bound(id,point(p));
for(const p of vodOpenVergeSupports)bound(cell(p.p),p.p,.75);
const [a,b]=vodOpenVergeSupports;
const dx=b.p[0]-a.p[0],dz=b.p[1]-a.p[1],pl=Math.hypot(dx,dz),nx=dz/pl,nz=-dx/pl;
const pieces=[0,.125,.25,.375,(576-a.p[0])/dx,.5,.625,.75,.875,1];
function wire(t:number,side:number):XYZ{
 return [a.p[0]+dx*t+nx*side,a.height+(b.height-a.height)*t-.22-2.42*t*(1-t),a.p[1]+dz*t+nz*side];
}
function along(t:number):XZ{return [a.p[0]+dx*t,a.p[1]+dz*t];}
for(let i=1;i<pieces.length;i++){
 const l=pieces[i-1]!,r=pieces[i]!,id=cell(along((l+r)*.5));
 bound(id,along(l),.51);bound(id,along(r),.51);
}
export const vodOpenVergeCellBounds:Readonly<Record<string,readonly number[]>>=Object.freeze(bounds);

/** Inserts no pavement, rail, driveway, traffic or private access. */
export function drawVodOpenVerge(s:Survey,activeGameCell?:string,overview=false,panorama=true){
 let owners=0,vergeTriangles=0,poles=0,wireSegments=0;
 const use=(id:string)=>!activeGameCell||activeGameCell===id;
 const prefix="kondratovo.vodoprovodnayaOpenVerge.";
 if(use("x6-z4"))for(const item of vodOpenVergeOwners){item.place(s,!overview&&panorama?"panorama":"archive");owners++;}
 for(const [id,tris] of Object.entries(surfaces)){
  if(!use(id))continue;
  for(const [a,b,c] of tris){
   s.tri(prefix+"green."+id,"roughGrassVerge","roadsideTurf",xyz(point(a!),.019),xyz(point(b!),.019),xyz(point(c!),.019),[0,1,0]);
   vergeTriangles++;
  }
 }
 if(!overview){
  for(const [i,p] of vodOpenVergeSupports.entries()){
   if(!use(cell(p.p)))continue;
   const k=prefix+"pole"+i;
   s.rod(k,"utilityPole","seamConcrete",xyz(p.p,.018),xyz(p.p,p.height),.14,.078,s.lod==="near"?7:5);
   s.rod(k+".span","utilityArm","fadedZincRoof",[p.p[0]-nx*.53,p.height-.22,p.p[1]-nz*.53],[p.p[0]+nx*.53,p.height-.22,p.p[1]+nz*.53],.027,.027,4);
   poles++;
  }
  if(s.lod!=="far")for(let i=1;i<pieces.length;i++){
   const l=pieces[i-1]!,r=pieces[i]!,id=cell(along((l+r)*.5));
   if(!use(id))continue;
   for(const side of [-.38,.38]){
    s.rod(prefix+"wire"+i+"."+side,"observedOverheadWire","black",wire(l,side),wire(r,side),.012,.012,4);
    wireSegments++;
   }
  }
 }
 return {owners,vergeTriangles,poles,wireSegments};
}