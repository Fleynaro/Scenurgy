import type {Survey,XYZ} from "../../../../../construction/observed-model";
import baked from "./school-approach.generated.json";
export const eastCivicApproachBounds=baked.bounds;
export const eastCivicApproachMetrics=baked.metrics;

/** Documentary pavement only: preserves the adjoining archive road and curb;
 * the near-field apron does not imply a new vehicle route. */
export function drawEastCivicApproach(s:Survey,cell?:string):void{
 for(const [id,tris] of Object.entries(baked.cells)){
  if(cell!==undefined&&id!==cell)continue;
  const point=(p:number[]):XYZ=>[p[0]!/1000,.049,p[1]!/1000];
  for(const [a,b,c] of tris)s.tri("kondratovo.expansion.eastCivic.approach."+id,"observedCivicEntrancePaving","courtyardPaver",point(a!),point(b!),point(c!),[0,1,0]);
 }
}
