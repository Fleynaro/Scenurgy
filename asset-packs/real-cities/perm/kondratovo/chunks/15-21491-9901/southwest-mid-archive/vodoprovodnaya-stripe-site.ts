import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./vodoprovodnaya-stripe-site.generated.json";

export const vodoprovodnayaStripedSiteEvidence=Object.freeze({
 ...source.sourceLawn,...source.metrics,witnesses:source.witnesses,
});
/** Attach only to this tower's existing game cell. The exact lawn contour is
 * observed beside the north public front; the asphalt return has approximate
 * width and is clipped to the already emitted road and exterior. */
export function drawVodoprovodnayaStripedSite(s:Survey):number{
 let n=0;
 const {lawn,visibleApron}=source.cells["x6-z10"];
 for(const [triangles,kind,ink,y] of [[lawn,"observedNorthLawn","roadsideTurf",.037],[visibleApron,"observedLawnApron","pavement",.039]] as const){
  for(const [a,b,c] of triangles){
   const at=(p:number[]):XYZ=>[p[0]!,y,p[1]!];
   s.tri("kondratovo.vodoprovodnaya.5197384206."+kind,kind,ink,at(a!),at(b!),at(c!),[0,1,0]);
   n++;
  }
 }
 return n;
}
