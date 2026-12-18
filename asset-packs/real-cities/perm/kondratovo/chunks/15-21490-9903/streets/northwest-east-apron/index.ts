import {Survey,type Ink,type XYZ,type XZ,type LOD} from "../../../../../../construction/observed-model";
import {measuredFoliage,type CrownKnot} from "../../../../../../construction/foliage-envelope";
import {courtyardCrownCoverage} from "../../../15-21490-9902/northwest-playgrounds/leaf-coverage";
import type {GalleryModel} from "@scenurgy/asset-sdk";
import patches from "./patches.json";
import {eastApronSurvey} from "./survey";
export {eastApronSurvey,northwestEastApronParking} from "./survey";
const id="nw.eastApron19391052.",up:XYZ=[0,1,0];
const A:XZ=[-185.48,-69.28],B:XZ=[-179.13,-69.59],l=Math.hypot(B[0]-A[0],B[1]-A[1]);
const u:XZ=[(B[0]-A[0])/l,(B[1]-A[1])/l],south:XZ=[u[1],-u[0]];
// Longitudinal u follows the actual small inset in the mapped green polygon.
// Positive d is open public pavement; no enclosed/private area is reconstructed.
const at=(t:number,d:number,y:number):XYZ=>[A[0]+u[0]*t+south[0]*d,y,A[1]+u[1]*t+south[1]*d];
const box=(s:Survey,n:string,k:string,ink:Ink,t:number,d:number,y:number,w:number,h:number,dp:number)=>s.box(id+n,k,ink,at(t,d,y),u,south,w,h,dp);
function curb(s:Survey,n:string,V:readonly XZ[],h:number){
 for(let i=1;i<V.length;i++){const a=V[i-1]!,b=V[i]!,len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.1)continue;
  const dir:XZ=[(b[0]-a[0])/len,(b[1]-a[1])/len],norm:XZ=[-dir[1],dir[0]];
  s.box(id+n,"wornConcreteKerb","stone",[(a[0]+b[0])*.5,h*.5+.026,(a[1]+b[1])*.5],dir,norm,len,h,.112);
 }}
function municipalBin(s:Survey,num:number,t:number,lid:number){
 const part="bin"+num+".",d=.86;const p=(x:number,v:number,h:number)=>at(t+x,d+v,h);
 const low=.245,top=1.19, w=.98,dep=.67, below=.75,depth=.50,body="storefrontGreen";
 // Muted green wheelie container with a tapered, rolled vessel, not a hollow cube.
 for(const side of [-1,1]as const){
  s.quad(id+part+"taper","publicRefuseContainer",body,p(-w/2,side*dep/2,top),p(w/2,side*dep/2,top),p(below/2,side*depth/2,low),p(-below/2,side*depth/2,low),[side*south[0],0,side*south[1]]);
  s.quad(id+part+"taper","publicRefuseContainer",body,p(side*w/2,-dep/2,top),p(side*w/2,dep/2,top),p(side*below/2,depth/2,low),p(side*below/2,-depth/2,low),[side*u[0],0,side*u[1]]);
 }
 box(s,part+"upperLip","binRolledLip","faceGreen",t,d,top+.011,w+.04,.043,dep+.05);
 const rear=-.34,front=.35,rise=.08;
 // One raised lid is visible; the other lids are down. Preserve the open pose
 // without modelling anything found inside the container.
 const rot=(v:number,h:number):readonly[number,number]=>{const c=Math.cos(lid),a=Math.sin(lid);return[rear+(v-rear)*c-h*a,top+.038+(v-rear)*a+h*c];};
 const hood=(x:number,v:number,h:number)=>{const [dd,y]=rot(v,h);return p(x,dd,y);};
 if(lid>.05)s.quad(id+part+"mouth","binMouth","black",p(-w*.46,-dep*.45,top+.024),p(w*.46,-dep*.45,top+.024),p(w*.46,dep*.45,top+.024),p(-w*.46,dep*.45,top+.024),up);
 for(const [a,ah,b,bh]of [[rear,.014,-.02,rise],[-.02,rise,front,.014]]as const){
  s.quad(id+part+"hood","hingedContainerLid","black",hood(-.51,a,ah),hood(.51,a,ah),hood(.51,b,bh),hood(-.51,b,bh),up);
  for(const z of [-1,1]as const)s.quad(id+part+"hoodSide","hingedContainerLid","black",hood(z*.51,a,0),hood(z*.51,a,ah),hood(z*.51,b,bh),hood(z*.51,b,0),[z*u[0],0,z*u[1]]);
 }
 if(s.lod!=="far"){
  box(s,part+"tag","unletteredBinPlate","chalk",t-.08,d+.34,.90,.30,.15,.019);
  for(const ux of [-.32,.32])for(const od of [-.18,.18]){
   const wh=p(ux,od,.172);s.rod(id+part+"wheel","binCaster","black",[wh[0]-.036*u[0],wh[1],wh[2]-.036*u[1]],[wh[0]+.036*u[0],wh[1],wh[2]+.036*u[1]],.076,.076,s.lod==="near"?8:5);}
  if(s.lod==="near")for(const a of [-.31,-.15,.15,.31]){
   s.rod(id+part+"rib","pressedContainerRib",body,p(a*.78,.255,.35),p(a,.337,1.08),.018,.021,5);}
 }}
function draw(s:Survey){
 // These are OFF the source ribbon. Vertices are fixed in millimetres and the
 // photographed apron remains unmarked; neither spline nor family of width rules changes.
 const v=(i:number):XYZ=>{const p=patches.points[i]!;return[p[0]!/1000,.026,p[1]!/1000];};
 for(let i=0;i<patches.indices.length;i+=3)s.tri(id+"apron","unmarkedCourtyardAsphalt","pavement",v(patches.indices[i]!),v(patches.indices[i+1]!),v(patches.indices[i+2]!),up);
 curb(s,"southKerb",[[-189.02,-82.63],[-184.98,-82.86],[-179.81,-83.17],[-172.18,-83.65]],.102);
 curb(s,"greenEdge",[[-188.02,-67.05],[-187.70,-68.32],[-187.07,-69.59],[-186.11,-70.55],[-185.8,-70.55]],.094);
 curb(s,"greenEdge",[[ -179.03,-70.30],[-178.81,-70.55],[-177.86,-69.91],[-176.27,-68.01],[-176.27,-67.69],[-177.54,-67.37],[-177.23,-61.68]],.094);
 const start=.65,end=l-.65,mid=(start+end)/2,width=end-start;
 // Ramp the apron lip toward the accessible street-facing side.
 const wt=width+.20;const p=(t:number,d:number,h:number)=>at(mid+t,d,h);
 s.quad(id+"landing","binPadConcrete","sill",p(-wt/2,.01,.093),p(wt/2,.01,.093),p(wt/2,1.64,.093),p(-wt/2,1.64,.093),up);
 s.quad(id+"ramp","shallowBinPadApron","sill",p(-wt/2,1.64,.093),p(wt/2,1.64,.093),p(wt/2-.06,2.01,.028),p(-wt/2+.06,2.01,.028),up);
 for(const t of [start,end]){box(s,"brickWing","publicRefuseScreen","russet",t,.88,.094+.77,.215,1.54,1.65);
  box(s,"wingCap","screenCoping","darkBrick",t,.88,1.65,.237,.043,1.68);}
 box(s,"paleRear","publicCorrugatedScreen","shutterBuff",mid,.13,.094+.77,width-.21,1.54,.085);
 box(s,"rearCap","screenCoping","zinc",mid,.13,1.65,width,.045,.11);
 if(s.lod!=="far")for(let t=start+.23;t<end-.1;t+=(s.lod==="near"?.105:.29))box(s,"rearSeam","screenMetalLap","shutterJoint",t,.180,.88,.015,1.47,.012);
 for(const [i,t,a]of [[0,mid-1.18,0],[1,mid,.035],[2,mid+1.18,.64]]as const)municipalBin(s,i,t,a);
 // Green street island behind the SCREEN is visible from both public approaches.
 // Crown extents are estimated. We do not infer species or objects beyond it.
 for(const [n,knots]of [
  ["west", [[-186.65,-67.2,.73,1.61,.045],[-186.10,-66.70,1.24,2.52,.045],[-185.22,-66.12,.91,2.02,.04]]],
  ["back", [[-185.73,-65.94,.76,2.25,.04],[-184.85,-65.57,1.38,3.21,.04],[-183.65,-65.52,1.02,2.80,.04],[-182.72,-65.61,.55,2.0,.04]]]
 ]as const){measuredFoliage(s,id+"island."+n,knots as readonly CrownKnot[],"cool");}
}
export function buildNorthwestEastApron(lod:LOD,cell:string):GalleryModel{
 if(cell!==eastApronSurvey.cell)return{meshes:[]};const s=new Survey(lod);draw(s);
 return{meshes:s.model().meshes.map(m=>m.material==="real-cities:storefrontGreen"?{...m,material:"real-cities:municipalBinEnamel",color:[.20,.31,.23],stock:"enamel",stockStrength:.47}:m.material==="real-cities:faceGreen"?{...m,material:"real-cities:municipalBinLip",color:[.25,.35,.26],stock:"enamel",stockStrength:.38}:m.material==="real-cities:pavement"?{...m,material:"real-cities-region:road",color:[.423,.416,.398],roughness:.94,metallic:0,stock:"asphalt",stockStrength:.37}:courtyardCrownCoverage(m,lod)),
  facts:{sourceRoad:eastApronSurvey.road,extraAsphaltM2:patches.areaM2,publicBins:3,virtualParkingPoses:4}};}
