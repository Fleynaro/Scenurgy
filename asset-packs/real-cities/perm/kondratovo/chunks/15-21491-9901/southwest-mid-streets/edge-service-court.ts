import type {Survey,XYZ,Ink} from "../../../../../construction/observed-model";
import source from "./edge-service-court.generated.json";

type Bounds=readonly [number,number,number,number];
const data=source.cells as Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
const result:Record<string,Bounds>={};
for(const [id,p] of Object.entries(data)){
 const a=Object.values(p).flat(2),xs=a.map(v=>v[0]!),zs=a.map(v=>v[1]!);
 result[id]=[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)];
}
export const southwestEdgeServiceCourtBounds=Object.freeze(result);
export const southwestEdgeServiceCourtEvidence=Object.freeze({
 ...source.exactRoads,lawn:source.sourceLawn,tile:source.tile,sites:source.sites,sourceJunctionOffsetM:source.junctionPairM,
 witnesses:source.witnesses,visualizationWidthM:source.fallbackWidthM,
});
/** Three original public-side surfaces, clipped at the selected boundary.
 * Width and finish are visual, not new navigation permissions. */
export function drawSouthwestEdgeServiceCourt(s:Survey,id?:string):number{
 let n=0;
 for(const [cell,g] of Object.entries(data)){
  if(id!==undefined&&cell!==id)continue;
  for(const [tag,triangles] of Object.entries(g)){
   const ink:Ink=tag==="lawn"?"roadsideTurf":tag==="19165314"?"vergeDirtTread":"roadWingTarmac";
   const y=tag==="lawn"?.041:.027;
   for(const [a,b,c] of triangles){
    const at=(p:number[]):XYZ=>[p[0]!,y,p[1]!];
    s.tri("kondratovo.southwest.edge-service-court."+tag+"."+cell,tag==="lawn"?"sourceLawn":"archiveCourtAccess",ink,at(a!),at(b!),at(c!),[0,1,0]);
    n++;
   }
  }
 }
 return n;
}
