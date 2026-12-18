import {Survey,type Ink,type XYZ} from "../../../../../construction/observed-model";
import layout from "./layout.json";
export const suvorovaFieldJunctionSource=layout;
const data=layout.groups as Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
export const suvorovaFieldJunctionCells=Object.keys(data);
const materials:Readonly<Record<string,{ink:Ink;kind:string;y:number;id:string}>>={
 asphalt:{ink:"roadWingTarmac",kind:"archivedSuvorovaAsphalt",y:.025,id:"13565979"},
 gravel:{ink:"vergeDirtTread",kind:"photographicFieldLinkSurface",y:.025,id:"3642986"},
 trail:{ink:"vergeDirtTread",kind:"archivedTrack",y:.017,id:"18357094"},
 shoulder:{ink:"soil",kind:"photographicDirtShoulder",y:.019,id:"bareRoadMargin"},
 verge:{ink:"roadsideTurf",kind:"photographicGreenShoulder",y:.012,id:"greenRoadMargin"},
};
// Panorama evidence is for a brush-covered verge as a class, not individually surveyed bushes.
// Seed solely from the observed strip's triangles so decoration cannot migrate into a private plot.
const shrubPositions=Object.fromEntries(Object.entries(data).map(([cell,layers])=>{
 const points:XYZ[]=[];
 for(const q of layers.verge??[]){
  const a=q[0]!,b=q[1]!,c=q[2]!;
  for(const [u,v,w] of [[.33,.33,.34],[.11,.63,.26],[.62,.17,.21],[.21,.19,.60]] as const){
   const x=(a[0]!*u+b[0]!*v+c[0]!*w)/1000,z=(a[1]!*u+b[1]!*v+c[1]!*w)/1000;
   if(points.some(p=>Math.hypot(p[0]-x,p[2]-z)<6.0))continue;
   points.push([x,.015,z]);
  }
 }
 return [cell,points.slice(0,11)];
}));
export const suvorovaFieldJunctionBounds:Readonly<Record<string,readonly number[]>>=Object.fromEntries(Object.entries(layout.bounds).map(([id,b])=>{
 const plants=shrubPositions[id]??[],xs=plants.map(p=>p[0]),zs=plants.map(p=>p[2]);
 return [id,[Math.min(b[0]!,Math.min(...xs)-1.10),Math.min(b[1]!,Math.min(...zs)-1.10),Math.max(b[2]!,Math.max(...xs)+1.10),Math.max(b[3]!,Math.max(...zs)+1.10)]];
}));
export function drawSuvorovaFieldJunction(s:Survey,activeGameCell?:string,overview=false){
 const count={asphalt:0,gravel:0,trail:0,shoulder:0,verge:0,brush:0};
 for(const [cell,layers] of Object.entries(data)){
  if(activeGameCell&&cell!==activeGameCell)continue;
  for(const [layer,triangles] of Object.entries(layers)){
   if(overview&&layer!=="asphalt"&&layer!=="gravel")continue;
   const m=materials[layer]!,to=(a:number[]):XYZ=>[a[0]!/1000,m.y,a[1]!/1000];
   for(const [a,b,c] of triangles){s.tri(`suvorovaField.${m.id}.${cell}`,m.kind,m.ink,to(a!),to(b!),to(c!),[0,1,0]);count[layer as keyof typeof count]++;}
  }
  if(overview||s.lod==="far")continue;
  for(const [i,[x,y,z]] of (shrubPositions[cell]??[]).entries()){
   const h=.68+(i%4)*.20,tag=`suvorovaField.approxBrush.${cell}.${i}`;count.brush++;
   for(let j=0;j<(s.lod==="near"?4:2);j++){
    const a=2.399*j+.70*i,dx=Math.sin(a)*.37,dz=Math.cos(a)*.37;
    if(s.lod==="near")s.rod(tag,"photographicBrushStem","bark",[x,y,z],[x+dx,h*.36,z+dz],.034,.015,5);
    s.rod(tag,"photographicBrushCanopy",j%2?"canopyOlive":"canopyCool",[x+dx,h*.24,z+dz],[x+dx*1.14,h*(.78+j*.08),z+dz*1.14],.40+(j%3)*.10,.09,s.lod==="near"?6:5);
   }
  }
 }
 return count;
}
