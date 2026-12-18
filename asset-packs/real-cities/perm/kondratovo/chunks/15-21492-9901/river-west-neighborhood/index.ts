import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./neighborhood.source.json";
import baked from "./neighborhood.generated.json";

type Patches=Readonly<Record<string,Readonly<Partial<Record<"road"|"walk",readonly number[][][]>>>>>;
const geometry:Patches=baked.cells;
export const westMulyankaNeighborhoodCellBounds=baked.bounds;
export const westMulyankaNeighborhoodSource=source;
export const westMulyankaNeighborhoodMetrics=baked.metrics;

/** Stable preview of two distinct components: class-8 access lanes and the
 * source pedestrian lines. The west source contact is not a new spine.
 * @param d Metre-space geometry accumulator for any active LOD.
 * @param gameCell Optional dedicated 96-m game cell owner.
 * @returns Number of submitted triangles. */
export function drawWestMulyankaNeighborhood(d:Survey,gameCell?:string):number{
 let count=0;
 for(const [id,p] of Object.entries(geometry)){
  if(gameCell!==undefined&&gameCell!==id)continue;
  for(const kind of ["road","walk"] as const){
   const parts=p[kind];if(!parts)continue;
   const lane=kind==="road", mat=lane?"vergeDirtTread":"footwayLinkPaving";
   const key="kondratovo.expansion.mulyankaNeighborhood."+kind+"."+id;
   const at=(p:number[]):XYZ=>[p[0]!/1000,lane?.025:.052,p[1]!/1000];
   for(const [a,b,c] of parts){
    d.tri(key,lane?"sourceNeighborhoodAccess":"sourceNeighborhoodFootway",mat,at(a!),at(b!),at(c!),[0,1,0]);
    count++;
   }
  }
 }
 return count;
}
