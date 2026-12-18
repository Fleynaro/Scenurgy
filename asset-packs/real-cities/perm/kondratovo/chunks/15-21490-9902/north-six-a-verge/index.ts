import {measuredFoliage} from "../../../../../construction/foliage-envelope";
import type {Survey,XYZ} from "../../../../../construction/observed-model";
import type {AreaTile} from "../../../area/types";
import {vergeBands,vergeEvidence as ev,vergeTrunks} from "./survey";
export {vergeBands,vergeEvidence,vergeTrunks} from "./survey";
/** A street-side planting only. No added asphalt, building, painted shadows or fake lawn;
 * support, extent and encounter sequence reside in the independent 9902 street owner. */
export function drawSixANorthVerge(s:Survey,tiles:readonly AreaTile[],cell?:string){
 const t=tiles.find(q=>q.key===ev.tile&&q.available);if(cell&&cell!==ev.cell||!t)return {bands:0,stems:0};
 const roads=new Set(t.streets.filter(a=>a.kind==="road").map(a=>a.id)),lawns=new Set(t.streets.filter(a=>a.kind==="green").map(a=>a.id));
 if(!roads.has(ev.sourceRoad))return {bands:0,stems:0};
 const active=new Set<string>();let stems=0;
 for(const p of vergeBands)if(lawns.has(p.lawn)){active.add(p.key);measuredFoliage(s,"karlmarx6a.northVerge."+p.key+".crown",p.knots,p.tone);}
 for(const [j,v]of vergeTrunks.entries())if(active.has(v.band)){
  const [x,z]=v.at,[dx,dz]=v.lean,base:XYZ=[x,.001,z],fork:XYZ=[x+dx,v.fork,z+dz],
   id="karlmarx6a.northVerge."+v.band+".visible"+j,side=j%2?1:-1,n=s.lod==="near"?7:s.lod==="mid"?5:4;
  s.rod(id+".trunk","surveyedStreetTrunk","bark",base,fork,v.radius,v.radius*.76,n);
  s.rod(id+".forkA","streetTreeFork","bark",fork,[x+.41*side+dx,2.92+j%3*.14,z+dz+.23],v.radius*.76,.033,n);
  s.rod(id+".forkB","streetTreeFork","bark",fork,[x-.56*side+dx,2.66+j%2*.18,z+dz-.26],v.radius*.57,.026,n);
  if(s.lod==="near")s.rod(id+".limb","streetTreeBranch","bark",[fork[0]+.21*side,v.fork+.60,fork[2]+.12],
   [fork[0]+.65*side,2.69,fork[2]-.06],.043,.017,5);
  stems++;
 }
 return {bands:active.size,stems};
}
