import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./surface.source.json";
import baked from "./surface.generated.json";

type Patches=Readonly<Record<string,Readonly<Partial<Record<"water"|"walk",readonly number[][][]>>>>>;
const patches:Patches=baked.cells;
export const mulyankaSurfaceCells=Object.keys(baked.cells);
export const mulyankaSurfaceCellBounds=baked.bounds;
export const mulyankaSurfaceMetrics=baked.metrics;
export const mulyankaSurfaceSource=source;
/** A common projection plane with enough offset to avoid z-fighting the
 * reference board. The archive maps a footprint; it does not supply water
 * elevation, depths, embankments, current or collision. */
export const nominalMulyankaSurfaceY=.012;

/** Render hydro_a 18839718 and the separately archived west-bank path.
 * @param d destination metric geometry accumulator at any LOD.
 * @param gameCell optional pre-clipped 96-m cell ID.
 * @returns Drawn triangles from the exact published source partition. */
export function drawMulyankaRiverSurface(d:Survey,gameCell?:string):number{
 let count=0;
 for(const [id,p] of Object.entries(patches)){
  if(gameCell!==undefined&&id!==gameCell)continue;
  for(const kind of ["water","walk"] as const){
   const parts=p[kind];if(!parts)continue;
   const water=kind==="water";
   const key="kondratovo.expansion.mulyanka."+(water?source.waterId:source.parkPath.id)+"."+id;
   const at=(p:number[]):XYZ=>[p[0]!/1000,water?nominalMulyankaSurfaceY:.052,p[1]!/1000];
   for(const [a,b,c] of parts){
    d.tri(key,water?"archivedWaterFootprint":"sourceParkPath",water?"stillWaterLayout":"vergeDirtTread",at(a!),at(b!),at(c!),[0,1,0]);
    count++;
   }
  }
 }
 return count;
}
