import type {Survey} from "../../../../../construction/observed-model";
import generated from "./network.generated.json";

type Box=readonly [number,number,number,number];
type Triangle=[number[],number[],number[]];
const tiles=generated.cells as unknown as Readonly<Record<string,Partial<Record<"road"|"walk"|"gravel"|"gravelShoulder",Triangle[]>>>>;
/** Original centerlines, explicit measured source contacts, and clipped provenance. */
export const shosseynayaNetworkEvidence=generated;
/** Bounds for each exactly-once gameplay owner. Dimensions are east/north metres. */
export const shosseynayaNetworkBounds=generated.bounds as unknown as Readonly<Record<string,Box>>;
/** Draw the union of validated public ribbons, or one independently streamed cell.
 * @param d destination metric Survey. @param cell omitted for the complete network.
 * @returns Number of modeled pavement triangles. */
export function drawShosseynayaNetwork(d:Survey,cell?:string,overview=false):number{
 let n=0;
 if(overview)for(const [a,b,c] of generated.overviewRoad){
  if(!a||!b||!c)continue;
  d.tri("kondratovo.shosseynaya.source-network.overview","archivedCarriageway","roadWingTarmac",[a[0]!,.027,a[1]!],[b[0]!,.027,b[1]!],[c[0]!,.027,c[1]!],[0,1,0]);n++;
 }
 for(const [id,t] of Object.entries(tiles)){
  if(cell!==undefined&&cell!==id)continue;
  const key="kondratovo.shosseynaya.source-network."+id;
  for(const kind of ["road","walk","gravel","gravelShoulder"] as const){
   if(overview&&kind!=="walk")continue;
   const walk=kind==="walk",ink=walk?"footwayLinkPaving":kind==="gravel"?"vergeDirtTread":kind==="gravelShoulder"?"roadsideTurf":"roadWingTarmac",y=walk?.029:.027;
   for(const [a,b,c] of t[kind]??[]){
    d.tri(key+"."+kind,walk?"archivedPedestrianLink":kind==="gravel"?"observedGravelCarriageway":kind==="gravelShoulder"?"observedGravelShoulder":"archivedCarriageway",ink,[a[0]!,y,a[1]!],[b[0]!,y,b[1]!],[c[0]!,y,c[1]!],[0,1,0]);
    n++;
   }
  }
 }return n;
}
