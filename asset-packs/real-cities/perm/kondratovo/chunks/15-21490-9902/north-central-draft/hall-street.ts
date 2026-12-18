import type {Survey,Ink,XYZ,XZ} from "../../../../../construction/observed-model";
import {deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import type {AreaTile} from "../../../area/types";
import data from "./hall-street.generated.json";

const surveyTile="15/21490/9902";
export const hallStreetCells=new Set(Object.keys(data.cells));
export const hallStreetStations=data.stations;
export const hallStreetAreas=data.areaM2;
export const hallStreetLengthM=data.lengthM;
type Caption=keyof typeof data.areaM2;
const finish:Record<Caption,readonly [string,Ink,number]>={
 curbs:["publicDriveCurb","sill",.104],
 playCourt:["smallPublicPavedCourt","pavement",.039],
 courtWalks:["existingCourtApproachComplement","footwayLinkPaving",.051],
 hallWalk:["registeredHallSideWalk","pavement",.058],
 "southPocket":["unmarkedParkingApron","roadWingTarmac",.025],
 "midPocket":["existingJunctionApron","roadWingTarmac",.025],
 "northPocket":["unmarkedParkingApron","roadWingTarmac",.025],
 "southShoulder":["existingDriveShoulder","roadWingTarmac",.025],
 "vergeShoulder":["existingDriveShoulder","roadWingTarmac",.025],
 courtMarkings:["wornDecorativePavementPaint","roadPaintHistoricWhite",.042]
};
const up:XYZ=[0,1,0],v=(a:readonly number[],h:number):XYZ=>[a[0]!/1000,h,a[1]!/1000];
const cellAt=(e:number,n:number)=>"x"+Math.floor(e/96)+"-z"+Math.floor(n/96);
// Small public plantings remain separated from the curved lawn divider and
// the paved plot. The same geometry is never re-instantiated in adjacent cells.
export const hallStreetTrees=[
 [192.70,26.42,5.32,1.53,.094,1.22], [190.36,31.28,3.98,1.19,.069,2.50],
 [194.95,39.77,4.52,1.42,.080,1.41],[191.49,46.84,4.46,1.54,.078,.72],
 [191.44,55.58,2.95,.64,.041,1.53],[194.29,81.97,3.74,.90,.041,2.67],
 [194.52,88.07,4.19,.91,.047,2.36],[194.26,92.63,3.63,.67,.033,1.28],
 [175.23,80.58,6.20,2.18,.103,2.03],[177.19,93.83,6.55,2.44,.109,1.20],
 [174.90,99.07,10.03,3.43,.245,2.43],[178.01,101.91,8.52,2.65,.192,1.38],
] as const;
const shrubs=[
 [172.48,34.92,1.38,.86],[171.67,39.40,1.67,1.03], [173.44,49.21,2.04,1.62],
 [173.62,52.73,2.35,1.62],[173.28,67.17,2.42,1.54],[174.08,70.63,2.76,1.30],
 [174.90,80.0,1.65,1.13],[173.19,85.28,2.68,1.32],
 [173.20,88.37,2.08,1.35],[170.95,91.11,2.12,1.10],[191.48,95.01,1.02,.52],
] as const;
type Pt=readonly number[];
type Geo={areaM2:number;triangles:readonly (readonly Pt[])[];sides?:readonly (readonly Pt[])[]};
function trunk(s:Survey,key:string,x:number,z:number,h:number,r:number,root:number,az:number){
 const rise:XYZ=[x+Math.sin(az)*r*.16,h*.77,z+Math.cos(az)*r*.11];
 s.rod(key+".trunk","publicTreeTrunk","bark",[x,.012,z],rise,root,Math.max(.019,root*.44),s.lod==="near"?8:5);
 const clusters=s.lod==="far"?3:h<5?4:6;
 for(let j=0;j<clusters;j++){
  const theta=az+j*2.39,q=j/(clusters-1),bx=rise[0]+Math.cos(theta)*r*.41,bz=rise[2]+Math.sin(theta)*r*.37,by=h*(.52+q*.34);
  if(s.lod!=="far"&&root>.065)s.rod(key+".fork."+j,"publicTreeBranch","bark",[x,h*(.31+q*.14),z],[bx,by+.41,bz],root*.38,root*.09,5);
  deciduousCrown(s,key+".crown."+j,[bx,by,bz],[r*(.94-q*.33),h*(.15+q*.019),r*(.78-q*.19)],theta,
    j%3===0?"canopyFadedOchre":"canopyOlive",true);
 }
}
function seat(s:Survey,key:string,[x,z,yaw]:readonly number[]){
 const az=yaw!*Math.PI/180,u:XZ=[Math.sin(az),Math.cos(az)],n:XZ=[Math.cos(az),-Math.sin(az)];
 for(const i of [-.67,.67]){
  const X=x!+i*u[0],Z=z!+i*u[1];
  s.rod(key+".leg","publicBenchSupport","seamConcrete",[X,.011,Z],[X,.435,Z],.046,.044,5);
 }
 const nSlats=s.lod==="far"?1:4;
 for(let j=0;j<nSlats;j++){
  const v=nSlats===1?0:(j-1.5)*.11;
  s.box(key+".seat","publicBenchSlat","faceGreen",[x!+v*n[0],.429,z!+v*n[1]],u,n,1.87,.044,nSlats===1?.43:.096);
 }
}
type Section={a:XZ;b:XZ;u:XZ;n:XZ;l:number};
const divider:Section[]=[];
for(let i=1;i<data.divider.length;i++){
 const a=data.divider[i-1]! as unknown as XZ,b=data.divider[i]! as unknown as XZ,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
 const N=Math.ceil(l/2.2),u:XZ=[dx/l,dz/l],n:XZ=[u[1],-u[0]];
 for(let j=0;j<N;j++)divider.push({a:[a[0]+dx*j/N,a[1]+dz*j/N],b:[a[0]+dx*(j+1)/N,a[1]+dz*(j+1)/N],u,n,l:l/N});
}
function panel(s:Survey,key:string,g:Section,last:boolean){
 const {a,b,u,n,l}=g,at=(t:number,y:number):XYZ=>[a[0]+(b[0]-a[0])*t,y,a[1]+(b[1]-a[1])*t];
 s.rod(key+".post","plantingEdgePost","seamConcrete",at(0,.01),at(0,.687),.035,.035,6);
 if(last)s.rod(key+".last","plantingEdgePost","seamConcrete",at(1,.01),at(1,.685),.035,.035,6);
 for(const y of [.205,.404,.601])s.box(key+".rail","plantingEdgeRail","baseGray",at(.5,y),u,n,l,.026,.032);
 if(s.lod!=="far")for(const q of s.lod==="mid"?[.21,.79]:[.16,.33,.68,.85])
  s.box(key+".brace","plantingEdgeRail","baseGray",at(q,.405),u,n,.024,.414,.027);
}
export function drawNorthCentralHallStreet(s:Survey,tiles:readonly Pick<AreaTile,"key"|"available">[],gameCell?:string){
 let ground=0,trees=0,canopies=0,seats=0,dividerPanels=0;
 const stats=()=>({area:+ground.toFixed(3),trees,canopies,seats,dividerPanels});
 if(!tiles.some(t=>t.available&&t.key===surveyTile)||gameCell&&!hallStreetCells.has(gameCell))return stats();
 for(const [cell,f] of Object.entries(data.cells)){if(gameCell&&gameCell!==cell)continue;
  for(const [kind,batch] of Object.entries(f) as [Caption,Geo][]){
   const [label,ink,h]=finish[kind],stem="nc1a.front."+cell+"."+kind;
   for(const [a,b,c] of batch.triangles)if(a&&b&&c)s.tri(stem,label,ink,v(a,h),v(b,h),v(c,h),up);
   for(const [a,b] of batch.sides??[])if(a&&b)s.quad(stem+".edge","publicCurbFace",ink,v(a,.004),v(b,.004),v(b,h),v(a,h),[(b[1]!-a[1]!)/1000,0,(a[0]!-b[0]!)/1000]);
   ground+=batch.areaM2;
  }
 }
 const owns=(e:number,n:number)=>!gameCell||gameCell===cellAt(e,n);
 for(const [i,t] of hallStreetTrees.entries())if(owns(t[0],t[1])){trunk(s,"nc1a.front.tree."+i,t[0],t[1],t[2],t[3],t[4],t[5]);trees++;}
 for(const [i,[x,z,h,r]] of shrubs.entries())if(owns(x,z)){
  for(let j=0,count=s.lod==="far"?2:4;j<count;j++){
   const a=j*2.43+i*.62,k=j/(count-1),X=x+Math.sin(a)*r*.24,Z=z+Math.cos(a)*r*.27;
   deciduousCrown(s,"nc1a.front.shrub."+i+".lobe."+j,[X,h*(.39+.135*k),Z],[r*(.82-k*.27),h*(.34+k*.061),r*.69],a,i%3===0?"canopyCool":"canopyOlive",true);}
  canopies++;
 }
 for(const [i,b] of data.benches.entries())if(owns(b[0]!,b[1]!)){seat(s,"nc1a.front.bench."+i,b);seats++;}
 for(const [i,g] of divider.entries())if(owns((g.a[0]+g.b[0])/2,(g.a[1]+g.b[1])/2)){
  panel(s,"nc1a.front.divider."+i,g,i===divider.length-1);dividerPanels++;}
 return stats();
}
