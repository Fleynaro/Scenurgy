import type {Ink,Survey,XYZ,XZ} from "../../../../../construction/observed-model";
import built from "./courtyard.generated.json";
import source from "./courtyard.source.json";

/** Three real MapToGame footways across this court, buffered around their
 * original centre lines. At shared edges published planes take precedence.
 * Turf comes from source rings; furniture and soil are a narrow photo fit. */
export const yablokovaCourtyardBounds=built.bounds;
export const yablokovaCourtyardEvidence=source;
type Patch={kind:string;tris:number[][][]};
type Fixture={id:string;kind:string;cell:string;at:number[];dir?:number[];length?:number;height?:number;radius?:number};
const cells:Readonly<Record<string,Readonly<Record<string,Patch>>>>=built.cells;
const fixtures:readonly Fixture[]=built.fixtures;
const palette:Readonly<Record<string,[Ink,string,number]>>={
 walk:["footwayLinkPaving","exactCourtyardFootway",.047],
 turf:["roadsideTurf","originalCourtyardLawn",.015],
 dirt:["vergeDirtTread","observedSandCourtEdge",.023],
};
const xyz=(p:number[],y:number):XYZ=>[p[0]!/1000,y,p[1]!/1000];
const id0="kondratovo.yablokova.4556209091.courtyard.";

function seat(s:Survey,f:Fixture){
 const [x,z]=f.at as [number,number],u=f.dir as [number,number],v:XZ=[u[1],-u[0]],l=f.length!;
 const id=id0+f.id,p=(a:number,y:number,b:number):XYZ=>[x+a*u[0]+b*v[0],y,z+a*u[1]+b*v[1]];
 // These two simple backless seats have a pale bent tubular frame and brown slats.
 for(const a of [-l/2+.116,l/2-.116]){
  const h=.025,r=.027,y=.437,segments=s.lod==="near"?7:5;
  for(const z of [-.20,.20]){
   s.rod(id,"courtBenchLeg","zinc",p(a,h,z),p(a,y,z*.81),r,r,segments);
  }
  s.rod(id,"courtBenchFrame","zinc",p(a,y,-.20),p(a,y,.20),r,r,segments);
 }
 if(s.lod==="near"){
  for(const b of [-.163,-.081,0,.081,.163])
   s.box(id,"courtBenchSlat","shopWalnut",p(0,.468,b),u,v,l,.040,.066);
 }else s.box(id,"courtBenchSlats","shopWalnut",p(0,.468,0),u,v,l,.040,.39);
}

/** One spruce visible across the approach, never an automatically repeated
 * row. Layered silhouettes retain depth at Mid without billboard photos. */
function spruce(s:Survey,f:Fixture){
 const [x,z]=f.at as [number,number],r=f.radius!,h=f.height!,id=id0+f.id;
 const sides=s.lod==="near"?9:6,layers=s.lod==="near"?6:4;
 s.rod(id,"courtSpruceTrunk","bark",[x,.012,z],[x,h*.95,z],.086,.026,sides);
 for(let i=0;i<layers;i++){
  const t=i/layers,base=h*(.12+t*.65),wide=r*(.99-t*.78),cap=h*(.43+t*.56);
  for(let side=0;side<sides;side++){
   const k=side*Math.PI*2/sides+i*.10,j=(side+1)*Math.PI*2/sides+i*.10;
   const amp=(u:number)=>wide*(1+.08*Math.sin(u*4+i));
   const a:XYZ=[x+Math.cos(k)*amp(k),base-.085*Math.sin(k*3),z+Math.sin(k)*amp(k)];
   const b:XYZ=[x+Math.cos(j)*amp(j),base-.085*Math.sin(j*3),z+Math.sin(j)*amp(j)];
   const ink:Ink=(i+side)%3===0?"canopyOlive":"canopyCool";
   s.tri(id,"courtSpruceBranchLayer",ink,a,b,[x,cap,z],[Math.cos((k+j)/2),.34,Math.sin((k+j)/2)]);
   s.tri(id,"courtSpruceNeedlesUnderneath","canopyCool",b,a,[x,base+.04,z],[0,-1,0]);
  }
 }
}
export function drawYablokovaCourtyard(s:Survey,cell?:string){
 let triangles=0,placed=0;
 for(const [k,lots] of Object.entries(cells)){
  if(cell!==undefined&&cell!==k)continue;
  for(const [name,q] of Object.entries(lots)){
   const [ink,kind,y]=palette[q.kind]!;
   for(const [a,b,c] of q.tris){
    s.tri(id0+name+"."+k,kind,ink,xyz(a!,y),xyz(b!,y),xyz(c!,y),[0,1,0]);
    triangles++;
   }
  }
 }
 if(s.lod!=="far")for(const q of fixtures){
  if(cell!==undefined&&cell!==q.cell)continue;
  if(q.kind==="seat")seat(s,q);
  else spruce(s,q);
  placed++;
 }
 return {triangles,placed};
}
