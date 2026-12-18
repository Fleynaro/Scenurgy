import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./public-advance.source.json";
import baked from "./public-advance.generated.json";

type PlanPatches=Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
const patches:PlanPatches=baked.cells,curbs:Readonly<Record<string,number[][][]>>=baked.curbs;
/** Global geometry is already partitioned at the 96 m grid in millimetres. */
export const yablokovaPublicAdvanceCells=Object.keys(patches);
export const yablokovaPublicAdvanceCellBounds=baked.bounds;
export const yablokovaPublicAdvanceMetrics=baked.metrics;
export const yablokovaPublicAdvanceSource=source;

const ink:Readonly<Record<string,Ink>>={road:"roadWingTarmac",roadSeam:"roadWingTarmac",walk:"footwayLinkPaving",walkSeam:"footwayLinkPaving"};
const zRoad=.025,zWalk=.12,key="kondratovo.expansion.yablokovaAdvance";
const to=(p:number[],y:number):XYZ=>[p[0]!/1000,y,p[1]!/1000];

/** Draw only the new verified public strip plus the two narrow old/new
 * cap joins. No existing source owner, road graph, building or camera changes.
 * @param d destination metric Survey; @param gameCell optional 96m cell ID.
 * @returns coverage counts for independently partitioned triangles. */
export function drawKondratovoYablokovaPublicAdvance(d:Survey,gameCell?:string){
 let cells=0,triangles=0,curbFaces=0;
 for(const [id,parts] of Object.entries(patches)){
  if(gameCell&&gameCell!==id)continue;
  cells++;
  for(const [part,nodes] of Object.entries(parts)){
   const finish=ink[part];if(!finish)throw Error("Unknown Yablokova public advance surface "+part);
   const walk=part.startsWith("walk"),seam=part.endsWith("Seam");
   const k=key+"."+(walk?source.walk.id:source.road.id)+"."+part+"."+id;
   const y=walk?zWalk:zRoad,t=seam?"archivePageSeam":walk?"sourceWalkway":"sourceRoadContinuation";
   for(const [a,b,c] of nodes)d.tri(k,t,finish,to(a!,y),to(b!,y),to(c!,y),[0,1,0]);
   triangles+=nodes.length;
  }
  for(const [i,pair] of (curbs[id]??[]).entries()){
   const a=to(pair[0]!,0),b=to(pair[1]!,0),y0=to(pair[0]!,zWalk),y1=to(pair[1]!,zWalk);
   d.quad(key+"."+source.walk.id+".edge."+id+"."+i,"exposedWalkwayEdge","seamConcrete",a,b,y1,y0,[b[2]-a[2],0,a[0]-b[0]]);
   curbFaces++;
  }
 }
 return {cells,triangles,curbFaces};
}
