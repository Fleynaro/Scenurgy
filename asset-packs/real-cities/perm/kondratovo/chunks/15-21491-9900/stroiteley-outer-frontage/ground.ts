import type {Survey,XYZ} from "../../../../../construction/observed-model";
import data from "./ground.generated.json";
type Box=readonly [number,number,number,number];
type Pt=readonly [number,number];
type Tri=readonly [Pt,Pt,Pt];
export const outerStroiteleyGroundEvidence=data;
export const outerStroiteleyGroundBounds:Readonly<Record<string,Box>>={[data.cell]:data.bounds as unknown as Box};
/** The photo-backed branch segment follows the signed source centerline and
 * subtracts existing pavement at its crossing; the ground is not redrawn. */
export function drawOuterStroiteleyGround(d:Survey,cell?:string):number{
 if(cell!==undefined&&cell!==data.cell)return 0;
 let n=0;
 const v=(p:Pt,y:number):XYZ=>[p[0],y,p[1]];
 const k="kondratovo.stroiteley.outer.ground";
 for(const [a,b,c] of data.walk as unknown as readonly Tri[]){
  d.tri(k+".18811717","signedCourtyardFootway","footwayLinkPaving",v(a,.029),v(b,.029),v(c,.029),[0,1,0]);
  n++;
 }
 for(const [id,faces] of Object.entries(data.lawns as unknown as Readonly<Record<string,readonly Tri[]>>))for(const [a,b,c] of faces){
  d.tri(k+"."+id,"signedCourtyardLawn","roadsideTurf",v(a,.014),v(b,.014),v(c,.014),[0,1,0]);n++;
 }
 return n;
}
