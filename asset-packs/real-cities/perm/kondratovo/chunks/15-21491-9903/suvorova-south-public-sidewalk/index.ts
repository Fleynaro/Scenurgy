import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import {deciduousCrown,multiStemDeciduous} from "../../../../../construction/multi-stem-deciduous";
import geometry from "./surface.generated.json";
import source from "./source.json";

export const suvorovaSouthPublicSidewalkSource=source, suvorovaSouthPublicSidewalkGeometry=geometry;
export const suvorovaSouthAsphalt=geometry.newFieldAsphalt as Readonly<Record<string,number[][][]>>;
const allCells=["x5-z-5","x5-z-6"] as const;
const ground=geometry.cells as Readonly<Record<string,Partial<Record<"walk"|"border"|"shoulder"|"paint",number[][][]>>>>;
const curbs=geometry.curbs as Readonly<Record<string,number[][][]>>;
const key="suvorova.southWalk.18357094",up:XYZ=[0,1,0];
const to=(p:readonly number[]):XZ=>[p[0]!,p[1]!];
const cellAt=(e:number,n:number)=>"x"+Math.floor(e/96)+"-z"+Math.floor(n/96);

function drawCurb(s:Survey,k:number,a:XZ,b:XZ){
 const e=b[0]-a[0],z=b[1]-a[1],l=Math.hypot(e,z),u:XZ=[e/l,z/l],n:XZ=[-u[1],u[0]],tag=key+".eastCurb"+k;
 const at=(d:number,h:number,t:number):XYZ=>[a[0]+u[0]*d+n[0]*t,h,a[1]+u[1]*d+n[1]*t];
 const h=.126+(k%7===2?.007:0);
 s.quad(tag+".face","publicConcreteKerbFace","panelConcrete",at(0,.026,.057),at(l,.026,.057),at(l,h,.057),at(0,h,.057),[n[0],0,n[1]]);
 s.quad(tag+".crown","roughConcreteKerbCrown",k%9===1?"stone":"sill",at(0,h,.057),at(l,h,.057),at(l,h+.013,-.064),at(0,h+.013,-.064),up);
 s.quad(tag+".back","publicConcreteKerbBack","seamConcrete",at(0,.014,-.064),at(l,.014,-.064),at(l,h+.013,-.064),at(0,h+.013,-.064),[-n[0],0,-n[1]]);
}
function plant(s:Survey,id:string,x:number,z:number,r:number,h:number,i:number){
 if(i%4===0){
  multiStemDeciduous(s,id,{at:[x,z],spread:[r*1.04,r*1.23],height:h,crownBase:.41,phase:1.55*i,seed:193+i*23,stems:3+i%2,drift:[Math.cos(i)*.19,Math.sin(i)*.11]});
  return;
 }
 const count=s.lod==="near"?7:s.lod==="mid"?5:3;
 deciduousCrown(s,id,[x,.61*h,z],[r*.89,.33*h,r*.99],.79*i,"canopyOlive");
 for(let j=0;j<count;j++){
  const a=2.39996*j+.81*i,d=.15+r*.37*(j%3),xx=x+Math.sin(a)*d,zz=z+Math.cos(a)*d*.82,y=h*(.34+.077*(j%6));
  s.rod(id+".stem","streetfrontShrubStem","bark",[x,.012,z],[xx,y,zz],.019,.009,s.lod==="near"?5:4);
  deciduousCrown(s,id,[xx,y,zz],[r*(.55+(j%3)*.039),h*.24,r*.62],a,j%5===3?"canopyFadedOchre":j%3===0?"canopyCool":"canopyOlive",true);
 }
}
const inks={
 walk:[.056,"footwayLinkPaving","actualEasternPublicSidewalk"],
 border:[.018,"roadsideTurf","photographedGreensBesideRaisedPavement"],
 shoulder:[.018,"vergeDirtTread","roughShoulderOutsideOriginalRoad"],
 paint:[.045,"roadPaintFadedWhite","photographedSolidRoadEdgeLine"],
} as const satisfies Record<string,readonly [number,Ink,string]>;

export function drawSuvorovaSouthPublicSidewalk(s:Survey,activeGameCell?:string){
 let walk=0,paint=0,verge=0,curb=0,crowns=0;
 for(const id of activeGameCell?[activeGameCell]:allCells){
  for(const kind of ["walk","border","shoulder","paint"] as const){
   const [height,ink,part]=inks[kind],p=(v:readonly number[]):XYZ=>[v[0]!,height,v[1]!];
   for(const [a,b,c] of ground[id]?.[kind]??[])if(a&&b&&c){
    s.tri(key+"."+kind+"."+id,part,ink,p(a),p(b),p(c),up);
    if(kind==="walk")walk++;else if(kind==="paint")paint++;else verge++;
   }
  }
  for(const [i,[a,b]] of (curbs[id]??[]).entries())if(a&&b){drawCurb(s,i,to(a),to(b));curb++;}
  for(const [i,[x,z,r,h]] of geometry.crownCentres.entries())if(x!==undefined&&z!==undefined&&r!==undefined&&h!==undefined&&cellAt(x,z)===id){
   plant(s,key+".crown"+i,x,z,r,h,i);crowns++;
  }
 }
 return {walk,paint,verge,curb,crowns};
}
