import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import data from "./link.generated.json";

type Box=readonly [number,number,number,number];
type Triangle=readonly [XZ,XZ,XZ];
const cells=data.cells as unknown as Readonly<Record<string,readonly Triangle[]>>;
export const kamskayaSouthGapEvidence=data;
export const kamskayaSouthGapBounds=data.bounds as unknown as Readonly<Record<string,Box>>;

/** Fill the documented gap and taper into the edge of the archived pavement.
 * The older section stays owned by the district renderer and is not copied. */
export function drawKamskayaSouthGap(d:Survey,cell?:string):number{
 let n=0;
 const [x0,z0]=data.connections.oldDistrictStart;
 const backX=-5.67,backZ=21.47,len=Math.hypot(backX,backZ);
 const v=([x,z]:XZ):XYZ=>[x,.025+.002*Math.max(0,Math.min(1,((x-x0!)*backX+(z-z0!)*backZ)/(12*len))),z];
 for(const [owner,ts] of Object.entries(cells)){
  if(cell!==undefined&&owner!==cell)continue;
  for(const [a,b,c] of ts){
   d.tri("kondratovo.kamskaya.south-public-gap."+owner,"signedKamskayaPublicCarriageway","roadWingTarmac",v(a),v(b),v(c),[0,1,0]);
   n++;
  }
 }
 return n;
}
