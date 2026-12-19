
import type {Survey,XYZ,XZ} from "../../../../../construction/observed-model";
import evidence from "./roadside.evidence.json";
import geometry from "./roadside.generated.json";

export const suvorovaRoadsideEvidence=evidence,suvorovaRoadsideGeometry=geometry;
const gras=geometry.greens as Readonly<Record<string,number[][][]>>;
const owners=geometry.supports as Readonly<Record<string,string>>;
const cellAt=(x:number,z:number)=>"x"+Math.floor(x/96)+"-z"+Math.floor(z/96);
const points=evidence.positions;
const first=points.find(p=>p.id==="eastNorth")!,last=points.find(p=>p.id==="eastSouth")!;
const dx=last.at[0]!-first.at[0]!,dz=last.at[1]!-first.at[1]!,len=Math.hypot(dx,dz);
const across:XZ=[-dz/len,dx/len],along:XZ=[dx/len,dz/len];
const up:XYZ=[0,1,0];
const records=points.map(p=>[p,owners[p.id]!] as const);
type Support=typeof points[number];

function pin(row:Support,acrossM:number,y:number):XYZ{
 const fraction=y/row.height;
 return [
  row.at[0]!+row.lean[0]!*fraction+across[0]*acrossM,y,
  row.at[1]!+row.lean[1]!*fraction+across[1]*acrossM,
 ];
}
// Only the witnessed eastern span is drawn. This is skyline decoration, not a
// design for any utility equipment or extrapolation of unsupported spans.
const offsets=[-.49,0,.49] as const;
const contact=(p:Support,u:number)=>pin(p,u,p.height-.332);
export const suvorovaRoadsideSpan=[...offsets.map(u=>({from:contact(first,u),to:contact(last,u)}))] as const;
const blend=(a:XYZ,b:XYZ,t:number):XYZ=>[
 a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-2.27*t*(1-t),a[2]+(b[2]-a[2])*t,
];
const fine=(profile:typeof suvorovaRoadsideSpan[number],steps:number)=>{
 const {from,to}=profile,a=from[0],z=from[2],diffX=to[0]-a,diffZ=to[2]-z;
 const split=(start:number,delta:number)=>{
  const ts:number[]=[];
  for(let i=Math.floor(Math.min(start,start+delta)/96)+1;i<=Math.floor(Math.max(start,start+delta)/96);i++){
   const t=(i*96-start)/delta;if(t>0&&t<1)ts.push(t);
  }
  return ts;
 };
 const stations=[...Array.from({length:steps+1},(_,i)=>i/steps),...split(a,diffX),...split(z,diffZ)].sort((l,r)=>l-r);
 return stations.slice(1).flatMap((t,i)=>{
  const b=stations[i]!;
  if(t-b<.0000001)return [];
  const c=blend(from,to,(t+b)*.5);
  return [{id:cellAt(c[0],c[2]),a:blend(from,to,b),b:blend(from,to,t)}];
 });
};
const wire=[suvorovaRoadsideSpan.map(p=>fine(p,17)),suvorovaRoadsideSpan.map(p=>fine(p,8))] as const;
const B:Record<string,number[]>={};
function bounds(id:string,p:readonly number[],r:number){
 let b=B[id];const [x,z]=p;if(x===undefined||z===undefined)return;
 if(!b){b=[x-r,z-r,x+r,z+r];B[id]=b;return;}
 b[0]=Math.min(b[0]!,x-r);b[1]=Math.min(b[1]!,z-r);b[2]=Math.max(b[2]!,x+r);b[3]=Math.max(b[3]!,z+r);
}
for(const [p,id] of records)bounds(id,p.at,2.1);
for(const [id,tris] of Object.entries(gras))for(const t of tris)for(const p of t)bounds(id,p,.001);
for(const pieces of wire[0])for(const w of pieces)for(const p of [w.a,w.b])bounds(w.id,[p[0],p[2]],.025);
export const suvorovaRoadsideBounds:Readonly<Record<string,readonly number[]>>=B;

function drawSupport(s:Survey,p:Support,id:string){
 const key="suvorova.southRoadside."+id+"."+p.id;
 const base=pin(p,0,-.035),head=pin(p,0,p.height),r=p.form==="crossarm"?.16:.145;
 s.rod(key+".mast","roadsideConcreteSupport","panelConcrete",base,head,r,r*.49,4);
 if(s.lod!=="far")s.rod(key+".skirt","concreteGroundCollar","stone",base,pin(p,0,.39),r+.028,r+.027,4);
 const q=p.height-.54;
 if(p.form==="crossarm"){
  s.rod(key+".arm","roadsideSupportBar","shopCharcoal",pin(p,-.63,q),pin(p,.63,q),.043,.043,4);
  if(s.lod!=="far"){
   for(const [i,d] of offsets.entries()){
    const at=contact(p,d);
    s.rod(key+".terminal."+i,"roadsideDarkCap","shopCharcoal",pin(p,d,q-.012),at,.047,.030,5);
   }
  }
 }else{
  const side=p.side==="west"?1:-1;
  const from=pin(p,0,p.height-1.11),end=pin(p,side*1.04,p.height-.64);
  s.rod(key+".bracket","streetSideBracket","shopCharcoal",from,end,.042,.034,5);
  s.box(key+".hood","closedStreetSideFitting","sill",end,across,along,.25,.085,.155);
 }
}
export function drawSuvorovaRoadside(s:Survey,activeGameCell?:string){
 let supports=0,cablePieces=0,greenPieces=0;
 const set=activeGameCell?[activeGameCell]:Object.keys(B);
 for(const id of set){
  for(const [p,owner] of records)if(id===owner){drawSupport(s,p,id);supports++;}
  const at=([x,z]:readonly number[]):XYZ=>[x!,.0185,z!];
  for(const [a,b,c] of gras[id]??[])if(a&&b&&c){
   s.tri("suvorova.southRoadside."+id+".grass","observedRoadsideGrassMargin","roadsideTurf",at(a),at(b),at(c),up);
   greenPieces++;
  }
  if(s.lod==="far")continue;
  for(const [i,line] of wire[s.lod==="near"?0:1].entries())for(const w of line)if(w.id===id){
   s.rod("suvorova.southRoadside."+id+".wire."+i,"photographedOverheadSilhouette","shopCharcoal",w.a,w.b,.014,.014,4);
   cablePieces++;
  }
 }
 return {supports,cablePieces,greenPieces};
}
