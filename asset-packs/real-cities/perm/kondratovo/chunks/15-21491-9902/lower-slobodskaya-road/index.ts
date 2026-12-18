import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import geometry from "./surface.generated.json";
type Box=readonly [number,number,number,number];
export const lowerSlobodskayaRoadSource=source,lowerSlobodskayaRoadGeometry=geometry;
const cells=geometry.populatedCells as Readonly<Record<string,Partial<Record<"road"|"paint",readonly number[][][]>>>>;
const bounds:Record<string,Box>={};
for(const [id,p] of Object.entries(cells)){
 const raw=[...(p.road??[]),...(p.paint??[])].flat(),e=raw.map(p=>p[0]!),n=raw.map(p=>p[1]!);
 bounds[id]=[Math.min(...e),Math.min(...n),Math.max(...e),Math.max(...n)];
}
const gatePoint:XZ=[geometry.gateCrossing[0]!,geometry.gateCrossing[1]!];
const alpha=source.gate.axis[0]!,beta=source.gate.axis[1]!,dist=Math.hypot(beta[0]!-alpha[0]!,beta[1]!-alpha[1]!);
const u:XZ=[(beta[0]!-alpha[0]!)/dist,(beta[1]!-alpha[1]!)/dist],n:XZ=[-u[1],u[0]], h=source.gate.estimatedClearWidthM/2;
const gateCell=`x${Math.floor(gatePoint[0]/96)}-z${Math.floor(gatePoint[1]/96)}`;
const b=bounds[gateCell];
if(b)bounds[gateCell]=[Math.min(b[0],gatePoint[0]-h-.20),Math.min(b[1],gatePoint[1]-1.21),
 Math.max(b[2],gatePoint[0]+h+.20),Math.max(b[3],gatePoint[1]+1.21)];
export const lowerSlobodskayaRoadBounds=Object.freeze(bounds);
const key="kondratovo.lowerSlobodskaya";
const steel="black",pt=(s:number,y:number,d=0):XYZ=>[gatePoint[0]+u[0]*s+n[0]*d,y,gatePoint[1]+u[1]*s+n[1]*d];
/** Static presentation of the photographed closed gate. Its source is the
 * archived crossing line, not a second driving axis or a runtime traffic
 * permission state. Nothing here declares routing into the estate. */
function gate(s:Survey){
 const id=key+".observedClosedGate633";
 for(const k of [-1,1]){
  const mid=k*h/2;
  s.box(id+".post","documentedClosedGatePost","seamConcrete",pt(k*(h+.055),.958),u,n,.17,1.90,.19);
  for(const yy of [.27,.84,1.53])s.box(id+".rail","documentedClosedGateRail",steel,pt(mid,yy),u,n,h,.045,.055);
  const bars=s.lod==="near"?17:s.lod==="mid"?10:6;
  for(let i=0;i<bars;i++){
   const x=k*(i+.65)*h/(bars+.12);
   s.box(id+".picket","documentedClosedGatePicket",steel,pt(x,.904),u,n,.027,1.36,.026);
  }
  if(s.lod!=="far")for(const d of [-1,1]){
   const x=mid-h*.34,y=mid+h*.34;
   s.rod(id+".crossBrace","actualGateBrace",steel,pt(x,.73+d*.27,.018),pt(y,.73-d*.27,.018),.020,.020,4);
  }
 }
}
export function drawLowerSlobodskayaRoad(s:Survey,cell?:string,overview=false){
 let triangles=0;
 for(const id of cell===undefined?Object.keys(cells):[cell]){
  const data=cells[id];if(!data)continue;
  for(const kind of ["road","paint"] as const){
   if(overview&&kind==="paint")continue;
   const y=kind==="road"?.025:.031;
   const emit=(p:readonly number[]):XYZ=>[p[0]!,y,p[1]!];
   for(const [a,b,c] of data[kind]??[]){
    if(!a||!b||!c)throw Error("Invalid authored Slobodskaya strip");
    s.tri(key+"."+kind+"."+id,kind==="road"?"sourceCarriageway":"observedPaintWitness",
     kind==="road"?"roadWingTarmac":"roadPaintFadedWhite",emit(a),emit(b),emit(c),[0,1,0]);
    triangles++;
   }
  }
  if(!overview&&id===gateCell)gate(s);
 }
 return {surfaceTriangles:triangles,observedClosedGate:!overview&&(cell===undefined||cell===gateCell)};
}