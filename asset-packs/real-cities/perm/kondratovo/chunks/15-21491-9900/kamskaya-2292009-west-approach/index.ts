import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {measuredFoliage, type CrownKnot} from "../../../../../construction/foliage-envelope";
import {drawKamskayaSilverPipe,kamskayaSilverPipeObservation} from "./portal";
import data from "./link.generated.json";

type Box=readonly [number,number,number,number];
type Triangle=readonly [XZ,XZ,XZ];
type Fragment={readonly id:string;readonly kind:"entry"|"green";readonly triangles:readonly Triangle[]};
const cells=data.cells as unknown as Readonly<Record<string,readonly Fragment[]>>;
export const kamskayaWestCourtEvidence=data;
// Biologically irregular crowns can cross the game-cell edge; keep the two
// whole crown bands resident with their one original owner.
export const kamskayaWestCourtBounds:Readonly<Record<string,Box>>={...data.bounds as unknown as Record<string,Box>, "x1-z3":[166.281,320.7,193.5,358.7]};

export const kamskayaWestCourtBushKnots={
 "3873099":[[174.8,347.6,1.9,3.8,.56],[178.9,348.6,2.1,4.9,.45],[183.1,348.6,1.45,3.45,.32]],
 "4708158":[[184.1,327.4,1.45,3.1,.42],[188.0,328.1,1.66,3.7,.32],[191.2,329.4,1.39,2.15,.22]],
} as const satisfies Record<string,readonly CrownKnot[]>;

/** Preserve the open photographed mouth and source greenery on both sides.
 * Never trace the unverified remainder of the lane or the old overhead run. */
export function drawKamskayaWestCourt(s:Survey,cell?:string,overview=false):number{
 let n=0;
 for(const [id,fs] of Object.entries(cells)){
  if(cell!==undefined&&cell!==id)continue;
  for(const f of fs){
   const drive=f.kind==="entry";
   if(overview&&!drive)continue;
   const at=(p:XZ):XYZ=>[p[0],drive?.027:.012,p[1]];
   for(const [a,b,c] of f.triangles)s.tri("kondratovo.kamskaya.west-court."+f.id+"."+id,drive?"observedKamskayaOpenGravelEntry":"signedKamskayaVerge",drive?"vergeDirtTread":"roadsideTurf",at(a),at(b),at(c),[0,1,0]);
   n+=f.triangles.length;
  }
 }
 if(!overview&&(cell===undefined||cell===kamskayaSilverPipeObservation.owner)){
  drawKamskayaSilverPipe(s);
  for(const [id,knots] of Object.entries(kamskayaWestCourtBushKnots))measuredFoliage(s,"kondratovo.kamskaya.west-court.green"+id,knots,"warm");
 }
 return n;
}
