import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

const up:XYZ=[0,1,0];
export const eastOriginalFootwaySource=source;
export const eastOriginalFootwayMetrics=baked.metrics;
export const eastOriginalFootwayBounds=baked.bounds;

/** This is a source-located pedestrian path, not a lane or a new connection.
 * At the old edge only uncovered triangles are added, using the same preview
 * material and elevation as the already assembled public layout. */
export function drawEastOriginalFootway(s:Survey,cell?:string):void{
 for(const [id,ts] of Object.entries(baked.cells)){
  if(cell!==undefined&&cell!==id)continue;
  const p=(a:readonly number[]):XYZ=>[a[0]!/1000,.032,a[1]!/1000];
  const name="kondratovo.mulyanka.eastOriginalFootway.17901971."+id;
  for(const [a,b,c] of ts)s.tri(name,"archivePedestrianPath","footwayLinkPaving",p(a!),p(b!),p(c!),up);
 }
}
