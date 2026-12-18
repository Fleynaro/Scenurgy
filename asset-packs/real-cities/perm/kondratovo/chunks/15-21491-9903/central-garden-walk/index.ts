import {Survey,type XYZ} from "../../../../../construction/observed-model";
import layout from "./layout.json";

export const centralGardenWalkSource=layout;
export const centralGardenWalkCells=Object.keys(layout.cells);
export const centralGardenWalkBounds:Readonly<Record<string,readonly number[]>>=layout.bounds;
export const centralGardenApproachEvidence={
 south:["1408462183_649011657_23_1759224435","1408459242_649011264_23_1759224430"],
 east:["1408464355_649010602_23_1759224698","1408463842_649007738_23_1759224691"],
 west:["1408459242_649011264_23_1759224430","1408456176_649011107_23_1759224422"],
} as const;
type Cell={road?:number[][][];walk?:number[][][]};
const byCell=layout.cells as Readonly<Record<string,Cell>>;
const p=(a:number[],y:number):XYZ=>[a[0]!/1000,y,a[1]!/1000];
/** A mapped narrow trail loop, not a new pedestrian crossing or a claim that
 * every path beyond the leafy street edge is public. Carriageway stays fixed. */
export function drawCentralGardenWalk(s:Survey,activeGameCell?:string,overview=false){
 const count={roadTriangles:0,walkTriangles:0};
 for(const [cell,g] of Object.entries(byCell)){
  if(activeGameCell&&cell!==activeGameCell)continue;
  for(const [a,b,c] of g.road??[]){
   s.tri("centralGardenWalk.16017387-16017385."+cell,"archivedNorthRoadApproach","roadWingTarmac",p(a!,.025),p(b!,.025),p(c!,.025),[0,1,0]);
   count.roadTriangles++;
  }
  if(overview)continue;
  for(const [a,b,c] of g.walk??[]){
   s.tri("centralGardenWalk.recordedFootways."+cell,"archivedGardenWalk","footwayLinkPaving",p(a!,.024),p(b!,.024),p(c!,.024),[0,1,0]);
   count.walkTriangles++;
  }
 }
 return count;
}
