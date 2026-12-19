import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

type Bounds=readonly[number,number,number,number];
const pos=(p:number[]):XYZ=>[p[0]!/1000,.029,p[1]!/1000];
export const stroiteleyCourtTriangle={...source,...baked};
export const stroiteleyCourtTriangleBounds:Readonly<Record<string,Bounds>>={[baked.cell]:baked.bounds as unknown as Bounds};
/** One purpose-built pedestrian splice, with no parking and no roads-only geometry. */
export function drawStroiteleyCourtTriangle(d:Survey,cell?:string):number{
 if(cell!==undefined&&cell!==baked.cell)return 0;
 for(const t of baked.triangles)d.tri("kondratovo.stroiteley.court-triangle.18811717.6357703",
  "signedCourtyardFootway","pavement",pos(t[0]!),pos(t[1]!),pos(t[2]!),[0,1,0]);
 return baked.triangles.length;
}
