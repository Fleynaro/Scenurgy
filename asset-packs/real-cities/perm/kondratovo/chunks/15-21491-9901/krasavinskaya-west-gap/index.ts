import type {Survey} from "../../../../../construction/observed-model";
import generated from "./network.generated.json";
type Box=readonly [number,number,number,number];
type Corners=readonly [number[],number[],number[]];
const tiles=generated.cells as unknown as Readonly<Record<string,{road:Corners[]}>>;
/** Public source contacts and the two exact cut vertices from the east road surface. */
export const krasavinskayaWestEvidence=generated;
/** Bounds for each exactly-once gameplay owner in local ENU metres. */
export const krasavinskayaWestBounds=generated.bounds as unknown as Readonly<Record<string,Box>>;
/** Finish the exact road corridor on the original Shkolnaya and north Mulyanka surfaces.
 * @param d destination metric Survey. @param cell omitted for the complete strip.
 * @returns Number of modeled pavement triangles. */
export function drawKrasavinskayaWest(d:Survey,cell?:string):number{
 let n=0;
 // Match .027 m at neighbouring west paving and .029 m at the east Mulyanka cut.
 const point=(p:number[])=>[p[0]!, .027+.002*Math.max(0,Math.min(1,(p[0]!-1001)/30.53)),p[1]!] as const;
 for(const [id,t] of Object.entries(tiles)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [a,b,c] of t.road){
   d.tri("kondratovo.krasavinskaya.west-gap."+id,"archivedCarriageway","roadWingTarmac",point(a),point(b),point(c),[0,1,0]);
   n++;
  }
 }return n;
}
