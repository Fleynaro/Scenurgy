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
 const count=s.lod==="near"?16:s.lod==="mid"?11:7,sides=s.lod==="near"?10:s.lod==="mid"?8:6;
 const rings=s.lod==="near"?[[-.90,.43],[-.50,.86],[-.08,1],[.40,.91],[.76,.64]]:
  s.lod==="mid"?[[-.90,.43],[-.24,.96],[.41,.91],[.77,.62]]:[[-.90,.43],[-.15,1],[.62,.76]];
 const dx=b![0]!-a![0]!,dz=b![1]!-a![1]!,width=Math.hypot(dx,dz),tx=dx/width,tz=dz/width;
 for(let k=0;k<count;k++){
  const t=(k+.5)/count,sway=.1*Math.sin(k*2.7);
  const x=a![0]!+dx*t-tz*sway,z=a![1]!+dz*t+tx*sway,h=.97+.22*(1+Math.sin(k*1.52)),
   span=width/count*.70+.13*Math.sin(k*2.3),side=.73,cy=h*.49,ry=h*.51,key=roadPublic+".hedge."+k;
  const leaf="observedHedgeFoliage",ink:Ink=k%5===2?"canopyCool":"canopyOlive";
  const ring=(j:number,y:number,scale:number):XYZ=>{
   const i=j%sides,psi=(i+.18*(k%3))*Math.PI*2/sides,noise=1+.07*Math.sin(k*1.6+i*2.3);
   const along=span*Math.cos(psi)*scale*noise,across=side*Math.sin(psi)*scale*noise;
   return [x+tx*along-tz*across,Math.max(.025,cy+ry*y),z+tz*along+tx*across];
  };
  const smooth=(p:XYZ):XYZ=>{
   const shiftedX=p[0]-x,shiftedZ=p[2]-z,
    along=(shiftedX*tx+shiftedZ*tz)/(span*span),across=(-shiftedX*tz+shiftedZ*tx)/(side*side);
   return [tx*along-tz*across,(p[1]-cy)/(ry*ry),tz*along+tx*across];
  };
  const top:XYZ=[x+.08*Math.sin(k),h,z-.07*Math.cos(k)];
  for(let j=0;j<sides;j++){
   for(let layer=1;layer<rings.length;layer++){
    const [y0,w0]=rings[layer-1]!,[y1,w1]=rings[layer]!,
     a0=ring(j,y0!,w0!),b0=ring(j+1,y0!,w0!),c0=ring(j+1,y1!,w1!),d0=ring(j,y1!,w1!);
    const na=smooth(a0),nb=smooth(b0),nc=smooth(c0),nd=smooth(d0);
    s.tri(key,leaf,ink,a0,b0,c0,na,[na,nb,nc]);s.tri(key,leaf,ink,a0,c0,d0,na,[na,nc,nd]);
   }
   const [y0,w0]=rings.at(-1)!,a0=ring(j,y0!,w0!),b0=ring(j+1,y0!,w0!),na=smooth(a0),nb=smooth(b0);
   s.tri(key,leaf,ink,a0,b0,top,[0,1,0],[na,nb,[0,1,0]]);
  }
 }
}
export function drawObservedPrigorodnayaStreet(s:Survey,cell?:string):void{
 for(const f of source.publicFrontage.fixtures){
  if(cell===undefined||assignments[f.id as keyof typeof assignments]===cell)drawFixture(s,f);
 }
 if(cell===undefined||cell===baked.hedgeCell)hedge(s);
}
