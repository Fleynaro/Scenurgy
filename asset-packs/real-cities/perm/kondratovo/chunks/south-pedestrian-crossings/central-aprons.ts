import type {Survey,XYZ} from "../../../../construction/observed-model";
import geometry from "./central-aprons.generated.json";
type ApronId=keyof typeof geometry;
/**
 * Match the archive's 25 mm render-plane offset, asphalt stock and colour.
 * Triangles cover only the complement of the published centerline ribbons,
 * mapped ground, paths and the sibling apron. No second road collision solid
 * is added over the measured origin. This visual correction has no gameplay
 * implications for the public road graph or the meaning of an archival class.
 * @param d Draw batch for the current native LOD.
 * @param crossing Corresponding stable source crossing ID.
 * @param scope Stable semantic prefix within the geographical owner.
 * @returns Covered additional pavement in square metres for stage receipts.
 */
export function drawCentralApron(d:Survey,crossing:ApronId,scope:string):number{
 const p=geometry[crossing];
 const point=(xy:readonly number[]):XYZ=>{
  const [e,n]=xy;
  if(e===undefined||n===undefined)throw Error("Invalid compiled pavement vertex");
  return [e/1000,.025,n/1000];
 };
 for(const [a,b,c] of p.triangles){
  if(!a||!b||!c)throw Error("Invalid compiled pavement triangle");
  d.tri(scope,"road","roadWingTarmac",point(a),point(b),point(c),[0,1,0]);
 }
 return p.areaM2;
}
