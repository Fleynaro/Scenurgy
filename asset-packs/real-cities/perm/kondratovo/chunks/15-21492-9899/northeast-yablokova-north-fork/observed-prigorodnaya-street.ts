import type {Ink, Survey, XYZ, XZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

const roadPublic="kondratovo.yablokovaNorthFork.public";
const assignments=baked.publicKit;
type Fixture=typeof source.publicFrontage.fixtures[number];

function concretePost(s:Survey,key:string,at:XZ,height:number){
 const [x,z]=at;
 s.rod(key,"photographedConcreteUtilityPole","panelConcrete",[x,0,z],[x,height,z],.13,.089,4);
}
function sign(s:Survey,key:string,at:XZ,normal:XZ,y:number){
 const e=Math.hypot(...normal),nx=normal[0]/e,nz=normal[1]/e,t: XZ=[nz,-nx];
 const p=(u:number,v:number,offset=.13):XYZ=>[at[0]+t[0]*u+nx*offset,y+v,at[1]+t[1]*u+nz*offset];
 const n:XYZ=[nx,0,nz];
 s.box(key+".blank","observedCrossingSignBack","fadedZincRoof",p(0,0,.104),t,[nx,nz],.59,.59,.040);
 s.quad(key+".blueField","observedPedestrianCrossingSign","blue",
  p(-.29,-.29),p(.29,-.29),p(.29,.29),p(-.29,.29),n);
 s.tri(key+".triangle","observedPedestrianSignTriangle","white",p(-.205,-.17,.134),p(.205,-.17,.134),p(0,.213,.134),n);
 if(s.lod==="far")return;
 // Plane-based silhouette represented as map-sign graphic, not a lane marking.
 s.rod(key+".person.head","observedPedestrianSymbol","black",p(-.018,.116,.141),p(-.018,.141,.141),.027,.023,6);
 const stroke=(id:string,a:readonly[number,number],b:readonly[number,number],r:number)=>
  s.rod(key+".person."+id,"observedPedestrianSymbol","black",p(...a,.145),p(...b,.145),r,r,4);
 stroke("body",[-.026,.091],[.015,-.035],.021);
 stroke("legA",[.015,-.035],[-.055,-.119],.017);
 stroke("legB",[.015,-.035],[.096,-.102],.017);
 stroke("armA",[-.026,.063],[-.101,.020],.014);
 stroke("armB",[-.026,.063],[.075,.031],.014);
}
function drawFixture(s:Survey,f:Fixture){
 const key=roadPublic+"."+f.id,at:XZ=[f.at[0]!,f.at[1]!];
 concretePost(s,key+".pole",at,f.heightM);
 if(f.kind==="crossingSignPost"&&"face" in f&&"signCenterM" in f)
  sign(s,key+".board",at,[f.face[0]!,f.face[1]!],f.signCenterM);
 if(f.kind==="bracedPole"&&"braceFoot" in f){
  const [x,z]=at,[e,n]=f.braceFoot;
  s.rod(key+".inclinedBrace","photographedConcreteBrace","panelConcrete",[e!,0,n!],[x,4.35,z],.083,.076,4);
 }
 if(f.kind==="utilityCabinetPole"){
  s.box(key+".cabinet","observedRoadsideUtilityCabinet","fadedZincRoof",[at[0]-.20,4.32,at[1]],[1,0],[0,1],.54,.84,.38);
  if(s.lod==="near")s.box(key+".latch","observedCabinetLatch","seamConcrete",[at[0]-.40,4.22,at[1]-.20],[1,0],[0,1],.088,.042,.016);
 }
}

/** Only a continuous foliage row is established by the views. The small
 * crowns are silhouette approximations, not named centimetre-placed plants. */
function hedge(s:Survey){
 const [a,b]=source.publicFrontage.hedge.endpoints;
 const count=s.lod==="near"?15:s.lod==="mid"?10:7,sides=s.lod==="far"?6:8;
 for(let k=0;k<count;k++){
  const t=(k+.5)/count, dx=b![0]!-a![0]!,dz=b![1]!-a![1]!,norm=Math.hypot(dx,dz);
  const sway=.13*Math.sin(k*2.7),x=a![0]!+dx*t-dz/norm*sway,z=a![1]!+dz*t+dx/norm*sway,h=.91+.24*(1+Math.sin(k*1.52)),
   r=norm/count*.66+.15*Math.sin(k*2.3), key=roadPublic+".hedge."+k;
  const radius=(j:number)=>r*(1+.11*Math.sin(k*1.6+j*2.3));
  const ring=(j:number,y:number,scale:number):XYZ=>{
   const psi=(j%sides)*Math.PI*2/sides,rr=radius(j%sides)*scale;
   // Lower LODs stretch along the photo-confirmed hedge, not into the road;
   // perpendicular width stays bounded by the baked one-metre guard.
   const along=rr*Math.cos(psi),across=.71*Math.sin(psi)*(1+.11*Math.sin(k*1.6+j*2.3));
   return [x+(dx*along-dz*across)/norm,y,z+(dz*along+dx*across)/norm];
  };
  const top:XYZ=[x+.09*Math.sin(k),h,z-.09*Math.cos(k)];
  for(let j=0;j<sides;j++){
   const l=ring(j,.04,.65),m=ring(j+1,.04,.65),u=ring(j,h*.60,1),v=ring(j+1,h*.60,1),
    out:XYZ=[u[0]-x,.4,u[2]-z],ink:Ink=(k+j)%4===0?"canopyOlive":"leaf2";
   s.quad(key,"observedHedgeFoliage",ink,l,m,v,u,out);
   s.tri(key,"observedHedgeFoliage",ink,u,v,top,out);
  }
 }
}
export function drawObservedPrigorodnayaStreet(s:Survey,cell?:string):void{
 for(const f of source.publicFrontage.fixtures){
  if(cell===undefined||assignments[f.id as keyof typeof assignments]===cell)drawFixture(s,f);
 }
 if(cell===undefined||cell===baked.hedgeCell)hedge(s);
}
