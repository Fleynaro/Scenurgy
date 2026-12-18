import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import data from "./link.generated.json";
type Box=readonly [number,number,number,number];
type Triangle=readonly [XZ,XZ,XZ];
const cells=data.cells as unknown as Readonly<Record<string,readonly Triangle[]>>;
export const northernVodoprovodnayaEvidence=data;
export const northernVodoprovodnayaBounds=data.bounds as unknown as Readonly<Record<string,Box>>;

/** Source centerline and checked same-elevation public connections. Width and
 * neutral unmarked pavement are provisional; no facade or landscape inference. */
export function drawNorthernVodoprovodnaya(d:Survey,cell?:string):number{
 let n=0;
 const v=(p:XZ):XYZ=>[p[0],.027,p[1]];
 for(const [owner,ts] of Object.entries(cells)){
  if(cell!==undefined&&owner!==cell)continue;
  for(const [a,b,c] of ts){
   d.tri("kondratovo.vodoprovodnaya.north."+owner,"signedVodoprovodnayaCarriageway","roadWingTarmac",v(a),v(b),v(c),[0,1,0]);
   n++;
  }
 }
 return n;
}
