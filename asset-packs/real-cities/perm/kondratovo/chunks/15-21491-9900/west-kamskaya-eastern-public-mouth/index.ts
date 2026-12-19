import through from "./eastern-through.generated.json";
import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import data from "./link.generated.json";

type Box=readonly [number,number,number,number];
type Triangle=readonly [XZ,XZ,XZ];
const cells=data.cells as unknown as Readonly<Record<string,readonly Triangle[]>>;
export const kamskayaEasternPublicMouthEvidence=data;
const mouthBounds=data.bounds as unknown as Readonly<Record<string,Box>>;
const throughBounds=through.bounds as unknown as Readonly<Record<string,Box>>;
export const kamskayaEasternThroughEvidence=through;
export const kamskayaEasternPublicMouthBounds:Readonly<Record<string,Box>>=Object.fromEntries(
 [...new Set([...Object.keys(mouthBounds),...Object.keys(throughBounds)])].map(k=>{
  const a=mouthBounds[k],b=throughBounds[k];
  return [k,a&&b?[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]:a??b!];
 }));
const throughCells=through.cells as unknown as Readonly<Record<string,readonly Triangle[]>>;

export function drawKamskayaEasternThrough(d:Survey,cell?:string):number{
 let n=0;
 const v=([x,z]:XZ):XYZ=>[x,.027,z];
 for(const [owner,ts] of Object.entries(throughCells)){
  if(cell!==undefined&&cell!==owner)continue;
  for(const [a,b,c] of ts){
   d.tri("kondratovo.kamskaya.eastern-through."+owner,"signedEastKamskayaRoad","pavement",v(a),v(b),v(c),[0,1,0]);
   n++;
  }
 }
 return n;
}

/** This passage alone is visible in the close source views. The signed
 * through continuation is rendered separately and does not imply access. */
export function drawKamskayaEasternPublicMouth(d:Survey,cell?:string):number{
 let n=0;
 const v=([x,z]:XZ):XYZ=>[x,.027,z];
 for(const [owner,ts] of Object.entries(cells)){
  if(cell!==undefined&&owner!==cell)continue;
  for(const [a,b,c] of ts){
   d.tri("kondratovo.kamskaya.eastern-public-mouth."+owner,"observedOpenKamskayaSideStreet","pavement",v(a),v(b),v(c),[0,1,0]);
   n++;
  }
 }
 return n;
}
