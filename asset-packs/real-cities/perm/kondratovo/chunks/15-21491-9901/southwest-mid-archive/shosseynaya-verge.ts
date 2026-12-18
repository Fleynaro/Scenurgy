import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./shosseynaya-verge.generated.json";

/** This narrow grass bank follows a rendered road edge, rather than the
 * unreliable projection of the neighboring historic fence. The source
 * roadway, widths and public access are never changed by this patch. */
export function drawShosseynayaVisibleVerge(s:Survey):number{
 for(const [a,b,c] of source.triangles){
  const at=(p:number[]):XYZ=>[p[0]!,.023,p[1]!];
  s.tri("kondratovo.shosseynaya.3497149.photoVerge","observedGrassShoulder","roadsideTurf",at(a!),at(b!),at(c!),[0,1,0]);
 }
 return source.triangles.length;
}
