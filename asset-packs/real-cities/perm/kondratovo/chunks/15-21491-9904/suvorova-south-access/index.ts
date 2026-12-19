
import type {Survey,XYZ} from "../../../../../construction/observed-model";
import {createSuvorovaStrip} from "../../15-21491-9903/suvorova-field-tail";
import geometry from "./surface.generated.json";
import source from "./source.json";

export const suvorovaSouthAccessGeometry=geometry,suvorovaSouthAccessSource=source;
const core=createSuvorovaStrip(geometry,"suvorova.southAccess");
const crossingFaces={mouth:[.033,"vergeDirtTread","archivedOpenSideLaneMouth"],crossing:[.039,"pavement","loweredSidewalkAcrossOpenMouth"]} as const;
const access=geometry.access as Readonly<Record<string,Partial<Record<keyof typeof crossingFaces,number[][][]>>>>;
export const suvorovaSouthAccessCells=core.cells;
export const suvorovaSouthAccessBounds=core.bounds;

export function drawSuvorovaSouthAccess(s:Survey,id?:string,overview=false){
 const result=core.draw(s,id,overview);
 const extra={mouth:0,crossing:0};
 if(overview)return {...result,...extra};
 for(const cell of id?[id]:Object.keys(access)){
  for(const [key,[y,ink,kind]] of Object.entries(crossingFaces) as [keyof typeof crossingFaces,(typeof crossingFaces)[keyof typeof crossingFaces]][]){
   const at=([x,z]:number[]):XYZ=>[x!,y,z!];
   for(const [a,b,c] of access[cell]?.[key]??[])if(a&&b&&c){
    s.tri("suvorova.southAccess.16164373."+cell+"."+key,kind,ink,at(a),at(b),at(c),[0,1,0]);
    extra[key]++;
   }
  }
 }
 return {...result,...extra};
}
