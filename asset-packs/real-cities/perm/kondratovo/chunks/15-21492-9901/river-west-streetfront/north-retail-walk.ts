import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./north-retail-walk.source.json";
import geometry from "./north-retail-walk.generated.json";

type Kind="lane"|"walk"|"crossing";
const cells:Readonly<Record<string,Readonly<Partial<Record<Kind,readonly number[][][]>>>>>=geometry.cells;
const inks={
 lane:["sourceRoadGap","roadWingTarmac"],
 walk:["sourceSidewalkGap","footwayLinkPaving"],
 crossing:["sourceUnpaintedCrossingApron","footwayLinkPaving"]
} as const satisfies Record<Kind,readonly [string,Ink]>;
export const northRetailWalkBounds=geometry.bounds;
export const northRetailWalkMetrics=geometry.metrics;
export const northRetailWalkSource=source;

/** Small, previously empty section between two existing owners. No stripes,
 * fences or new alignments inferred from the source crossing class. */
export function drawNorthRetailWalk(s:Survey,cell?:string):void{
 for(const [id,p] of Object.entries(cells)){
  if(cell!==undefined&&cell!==id)continue;
  for(const kind of ["lane","walk","crossing"] as const){
   const [label,ink]=inks[kind],realId=kind==="lane"?source.arterial:kind==="walk"?source.parallelWalkId:source.id;
   const at=(p:number[]):XYZ=>{
    const x=p[0]!/1000,z=p[1]!/1000;
    // Blend only the nominal seam heights of existing west/north geometry.
    const blend=Math.max(0,Math.min(1,(z-1097)/46.5));
    const h=kind==="lane"?.025+.004*blend:kind==="crossing"?.036:.12-.088*blend;
    return [x,h,z];
   };
   const owner="kondratovo.expansion.northRetailWalk."+realId+"."+id;
   for(const [a,b,c] of p[kind]??[])s.tri(owner,label,ink,at(a!),at(b!),at(c!),[0,1,0]);
  }
 }
}
