import type {Survey,XYZ,Ink,XZ} from "../../../../../construction/observed-model";
import {deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import source from "./source.json";
import geometry from "./banks.generated.json";

export const sadovoeLowerPublicLaneSource=source, sadovoeLowerPublicLaneGeometry=geometry;
export const sadovoeLowerPublicLaneCell="x3-z-5";
const key="sadovoe.lowerPublicLane14816743", up:XYZ=[0,1,0];
const frac=(i:number)=>{const a=Math.sin(i*37.721+2.6)*38754.28;return a-Math.floor(a);};
const point=(p:readonly number[]):XZ=>[p[0]!,p[1]!];
const finish={
 walk:[.056,"pavement","observedLowerAsphaltFootway"],
 apron:[.029,"roadWingTarmac","matchingPublicLaneApron"],
 soil:[.016,"vergeDirtTread","dryPlantedVergeSoil"],
} as const satisfies Record<string,readonly [number,Ink,string]>;
function curb(s:Survey,k:string,a:XZ,b:XZ,j:number){
 const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),u:XZ=[dx/l,dz/l],n:XZ=[-u[1],u[0]],tag=key+".curb."+k;
 const h=(k==="turn"?.125:.103)+(j%5===3?.008:0),c:Ink=j%7===1?"stone":"sill";
 const at=(t:number,y:number,d:number):XYZ=>[a[0]+t*dx+d*n[0],y,a[1]+t*dz+d*n[1]];
 // Mitre before bending around the path; sectional lengths follow the
 // photographed radius and no cast cap runs on the original asphalt.
 s.quad(tag+".road","shapedConcreteCurbStreetFace","panelConcrete",at(0,.022,.065),at(1,.022,.065),at(1,h-.018,.065),at(0,h-.018,.065),[n[0],0,n[1]]);
 s.quad(tag+".top","bevelledConcreteCurbTop",c,at(0,h-.018,.065),at(1,h-.018,.065),at(1,h,-.052),at(0,h,-.052),up);
 s.quad(tag+".verge","lowConcreteCurbRear","seamConcrete",at(0,.014,-.052),at(1,.014,-.052),at(1,h,-.052),at(0,h,-.052),[-n[0],0,-n[1]]);
}
function dryTufts(s:Survey,[a,b,c]:readonly [XYZ,XYZ,XYZ],seed:number){
 if(s.lod==="far")return 0;
 const area=Math.abs((b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2]))*.5;
 const count=Math.floor(area*(s.lod==="near"?3.44:1.75));
 for(let j=0;j<count;j++){
  const k=seed*117+j*37,u=Math.sqrt(.14+.72*frac(k+23)),v=.09+.82*frac(k+73);
  const x=a[0]*(1-u)+u*(b[0]*(1-v)+c[0]*v),z=a[2]*(1-u)+u*(b[2]*(1-v)+c[2]*v);
  const r=.024+.039*frac(k+13),h=.05+.162*frac(k+83),spin=frac(k+6)*Math.PI*2;
  for(let i=0;i<(s.lod==="near"?4:2);i++){
   const yaw=spin+i*2.3999,dx=Math.sin(yaw),dn=Math.cos(yaw);
   const p:XYZ=[x+dn*r,.02,z+dx*r],q:XYZ=[x-dn*r,.02,z-dx*r],tip:XYZ=[x+dx*h*.46,.02+h,z+dn*h*.37];
   const shade=frac(k+i*39),ink:Ink=shade<.42?"leaf":shade<.64?"canopyFadedOchre":"leaf3";
   s.tri(key+".grass","dryGrassBlade",ink,p,q,tip,[dx,.02,dn]);
  }
 }
 return count;
}
function clump(s:Survey,p:XZ,k:number){
 for(let j=0;j<4;j++){
  const a=2.39996*j+k*1.35;
  const x=p[0]+.37*Math.cos(a),z=p[1]+.32*Math.sin(a),swing=.56+.07*j;
  s.rod(key+".lowClump"+k,"lowVolunteerStem","bark",[p[0],.014,p[1]],[x,.53+.11*j,z],.024,.009,s.lod==="near"?5:4);
  deciduousCrown(s,key+".lowClump"+k,[x,swing,z],[.47,.36+.025*j,.45],a,
    j%3===0?"canopyFadedOchre":"canopyOlive",true);
 }
}
export function drawSadovoeLowerPublicLane(s:Survey,cell?:string){
 let triangles=0,sections=0,tufts=0,shrubs=0;
 if(cell!==undefined&&cell!==sadovoeLowerPublicLaneCell)return {triangles,sections,tufts,shrubs};
 for(const k of ["walk","apron","soil"] as const){
  const [height,ink,kind]=finish[k],p=(v:readonly number[]):XYZ=>[v[0]!,height,v[1]!];
  for(const [a,b,c] of geometry.parts[k])if(a&&b&&c){
   const f=[p(a),p(b),p(c)] as const;
   s.tri(key+"."+k,kind,ink,...f,up);triangles++;
   if(k==="soil")tufts+=dryTufts(s,f,triangles);
  }
 }
 for(const k of ["curbCorner","curbShop","curbTurn"] as const){
  for(const [j,[a,b]] of geometry.parts[k].entries())if(a&&b){curb(s,k,point(a),point(b),j);sections++;}
 }
 for(const [i,p] of [source.fittedShrub,source.fittedClump].entries()){clump(s,point(p),i);shrubs++;}
 return {triangles,sections,tufts,shrubs};
}
