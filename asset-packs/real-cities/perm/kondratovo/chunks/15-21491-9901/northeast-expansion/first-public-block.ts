import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import {roadSign} from "../../../../../signs/public-street-signs";
import generated from "./first-public-block.generated.json";
import source from "./first-public-block.source.json";

type Rim={northWalk?:number[][][];southWalk?:number[][][]};
type NamedCells=Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
const patches:NamedCells=generated.cells,curbs:Readonly<Record<string,Rim>>=generated.curbs;
const key="kondratovo.expansion.yablokovaPublic";
const crossing=source.features.find(f=>f.role==="crossing")!;
const roadY=.025;
const finish={
 sideStreet:{id:"11855555",ink:"roadWingTarmac",kind:"sourceSideStreet"},
 northWalk:{id:"10548035",ink:"footwayLinkPaving",kind:"sourceWalkway"},
 southWalk:{id:"1681789",ink:"pavement",kind:"sourceWalkway"},
} as const satisfies Record<string,{id:string;ink:Ink;kind:string}>;

export const yablokovaFirstPublicBlockSource=source;
export const yablokovaFirstPublicBlockMetrics=generated.metrics;
/** These three game owners are already crossed by the main route but may
 * have bigger visual bounds; array order is stable, independent of walk LOD. */
export const yablokovaFirstPublicBlockCells=Object.keys(patches);
export const yablokovaFirstPublicBlockCellBounds=generated.bounds;

/** Convert the derived millimetres back to Babylon metres (Y up). Curb faces
 * use the same local depression as the sidewalk top at the original zebra. */
function walkwayY(kind:"northWalk"|"southWalk",e:number,n:number){
 const a=crossing.points[kind==="northWalk"?1:0]!;
 return roadY+.095*Math.min(1,Math.hypot(e-a[0]!,n-a[1]!)/1.9);
}
function metre(p:number[],height:number):XYZ {
 if(p.length!==2)throw Error("Yablokova first public block must have planar ENU samples");
 return [p[0]!/1000,height,p[1]!/1000];
}

/** Draw the observed first Yablokova block adjacent to the unchanged archive
 * ribbon. No route, base owner, heightfield or immutable source is modified.
 * @param d - Existing 1:1 ENU rendering sink.
 * @param gameCell - Optional x/east,z/north 96 m game owner; missing emits all.
 * @returns Counts of independently drawn ground patches, paint fragments and poles.
 */
export function drawYablokovaFirstPublicBlock(d:Survey,gameCell?:string){
 let cells=0,groundTriangles=0,paintTriangles=0,postCount=0,curbFaces=0;
 for(const [id,part] of Object.entries(patches)){
  if(gameCell&&gameCell!==id)continue;
  cells++;
  for(const [surface,t] of Object.entries(part)){
   const f=Object.hasOwn(finish,surface)?finish[surface as keyof typeof finish]:undefined;
   if(!f&&!surface.startsWith("zebra"))throw Error("Unknown Yablokova block surface "+surface);
   const name=key+"."+(f?.id??crossing.id)+"."+surface+"."+id;
   for(const [a,b,c] of t){
    const y=(p:number[])=>surface==="southWalk"||surface==="northWalk"?
      walkwayY(surface,p[0]!/1000,p[1]!/1000):f?roadY:roadY+.007;
    d.tri(name,f?.kind??"observedZebra",f?.ink??"roadPaintFadedWhite",
       metre(a!,y(a!)),metre(b!,y(b!)),metre(c!,y(c!)),[0,1,0]);
    if(f)groundTriangles++;else paintTriangles++;
   }
  }
  for(const side of ["northWalk","southWalk"] as const)for(const [i,pair] of (curbs[id]?.[side]??[]).entries()){
   const a=metre(pair[0]!,0),b=metre(pair[1]!,0),ap:XYZ=[a[0],walkwayY(side,a[0],a[2]),a[2]],
    bp:XYZ=[b[0],walkwayY(side,b[0],b[2]),b[2]];
   const edge:[number,number]=[b[0]-a[0],b[2]-a[2]];
   // The compiler preserves winding around the sidewalk; cell-cut edges
   // never get kerbs of their own. Bottom at nominal terrain, not road paint.
   d.quad(key+"."+finish[side].id+".curb."+id+"."+i,"exposedWalkwayEdge","seamConcrete",a,b,bp,ap,[edge[1],0,-edge[0]]);
   curbFaces++;
  }
  for(const [i,p] of source.estimate.crossingPosts.entries())if(p.cell===id){
   // Both approach photographs show a yellow-bordered crossing face on
   // each verge. Build a reverse sign face, never a second pole.
   const tilt=p.facing*Math.PI/180,stem=key+"."+crossing.id+".post"+i;
   roadSign(d,stem+".front","crossing",p.east,p.north,p.facing,true,p.centerY);
   roadSign(d,stem+".reverse","crossing",p.east-.06*Math.sin(tilt),p.north-.06*Math.cos(tilt),p.facing+180,false,p.centerY);
   postCount++;
  }
 }
 return {cells,groundTriangles,paintTriangles,postCount,curbFaces};
}
