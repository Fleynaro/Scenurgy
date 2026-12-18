import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import pair from "./pair.generated.json";
export const kamskayaNorthPairEvidence=pair;
export type NorthPairSource=typeof pair.groups[keyof typeof pair.groups];

export function drawNorthPairRoof(d:Survey,k:string,c:NorthPairSource,o:XZ,ink:Ink){
 for(const [a,b,v] of c.roofTriangles){
  if(!a||!b||!v)throw Error("Invalid Kamskaya roof profile");
  const w=(p:readonly number[]):XYZ=>[p[0]!-o[0],p[2]!,p[1]!-o[1]];
  d.tri(k+".roof","surveyedKamskayaHippedRoof",ink,w(a),w(b),w(v),[0,1,0]);
 }
}
