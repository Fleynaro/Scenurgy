import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import source from "./frontage-site.generated.json";

type Bounds=readonly [number,number,number,number];
type Geometry=Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
const patches=source.cells as Geometry;
const cells:Record<string,Bounds>={};
const keep=(id:string,[x,z]:readonly number[],r=0)=>{
 const b=cells[id];cells[id]=b?[Math.min(b[0],x!-r),Math.min(b[1],z!-r),Math.max(b[2],x!+r),Math.max(b[3],z!+r)]:[x!-r,z!-r,x!+r,z!+r];
};
for(const [id,p] of Object.entries(patches))for(const tri of Object.values(p).flat())for(const xy of tri)keep(id,xy);
function owned(lines:readonly number[][][],r:number){
 return lines.map((v,i)=>{
  const a=v[0]!,b=v.at(-1)!;
  const cell="x"+Math.floor((a[0]!+b[0]!)/192)+"-z"+Math.floor((a[1]!+b[1]!)/192);
  for(const p of v)keep(cell,p,r);
  return {cell,pts:v,i};
 });
}
const curbLines=owned(source.curbs,.095),timber=owned(source.timberFence,.135);
export const southwestFrontageSiteBounds=Object.freeze(cells);
export const southwestFrontageSiteEvidence={sourceLawn:source.sourceLawn,metrics:source.metrics,witnesses:source.witnesses};

const fills:Readonly<Record<string,{ink:Ink;y:number}>>={
 lawn1099659:{ink:"roadsideTurf",y:.044},
 galleryWalk:{ink:"pavement",y:.061},
 cornerFootLink:{ink:"courtyardPaver",y:.056},
 openCourtMouth:{ink:"vergeDirtTread",y:.026},
};
const pos=([x,z]:number[],y:number):XYZ=>[x!,y,z!];
const axes=(a:number[],b:number[])=>{
 const x=b[0]!-a[0]!,z=b[1]!-a[1]!,l=Math.hypot(x,z);
 const u:XZ=[x/l,z/l],n:XZ=[-z/l,x/l];
 return {l,u,n};
};
/** Public-side site surfaces only. The true threshold stays with the tower
 * builder; no parked vehicles, utilities or fabricated access controls. */
export function drawSouthwestFrontageSite(s:Survey,cell?:string):number{
 let emitted=0;
 for(const [id,b] of Object.entries(patches)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [tag,triangles] of Object.entries(b)){
   const f=fills[tag];if(!f)throw Error("Unknown southwest site material "+tag);
   for(const [a,b,c] of triangles){
    if(!a||!b||!c)throw Error("Invalid southwest site triangle");
    s.tri("kondratovo.southwest.tower-site."+tag+"."+id,tag,f.ink,pos(a,f.y),pos(b,f.y),pos(c,f.y),[0,1,0]);
    emitted++;
   }
  }
 }
 for(const {cell:id,pts,i} of curbLines){
  if(cell!==undefined&&cell!==id)continue;
  for(const [j,b] of pts.entries()){
   const a=pts[j-1];if(!a)continue;const {l,u,n}=axes(a,b);
   s.box("kondratovo.southwest.tower-site.curb."+i+"."+j,"lawnCurb","sill",[(a[0]!+b[0]!)/2,.087,(a[1]!+b[1]!)/2],u,n,l,.138,.114);
   emitted++;
  }
 }
 for(const {cell:id,pts,i} of timber){
  if(cell!==undefined&&cell!==id)continue;
  for(const [j,b] of pts.entries()){
   const a=pts[j-1];if(!a)continue;const {l,u,n}=axes(a,b),h=1.38;
   const x=a[0]!,z=a[1]!,at=(d:number,y:number):XYZ=>[x+d*u[0],y,z+d*u[1]];
   const tag="kondratovo.southwest.timber-site.observedBoards."+i+"."+j;
   s.box(tag+".boards","timberFenceBoards","shopWalnut",at(l/2,h*.54),u,n,l,.93*h,.046);
   for(const [v,d] of [0,l].entries())s.box(tag+".post"+v,"timberFencePost","bark",at(d,h*.5),u,n,.10,h,.10);
   if(s.lod!=="far")for(let k=1,narrow=Math.floor(l/.165);k<narrow;k++){
    const d=k*l/narrow;
    s.box(tag+".weatheredSeam"+k,"timberBoardSeam","shutterJoint",at(d,h*.54),u,n,.022,.92*h,.053);
   }
   emitted++;
  }
 }
 return emitted;
}
