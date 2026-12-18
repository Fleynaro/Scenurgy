import type {Survey,XZ} from "../../../../../construction/observed-model";
import type {SourceShell} from "../kamskaya-south-frontages/facade-frame";
import {kamskayaWestRowEvidence,paintWestRow} from "./row-frame";

const c=kamskayaWestRowEvidence.groups["105885324"];
const lower=[.114,.213,.306,.413,.556],upper=[...lower,.659,.771,.878];

export function drawKamskayaNineteen(d:Survey,g:SourceShell,o:XZ):boolean{
 return paintWestRow(d,g,c,o,"fadedZincRoof","pale",(_,{face,inset,len},i)=>{
  if(d.lod==="far")return;
  if(i===c.streetWall){
   for(const [f,y] of [1.01,3.54,6.03].entries())for(const [j,t] of (f===2?upper:lower).entries()){
    const x=t*len,w=j%3===0?1.54:1.04,key="street"+f+"-"+j;
    // The muted red bricks are small fields beside sash groups, not full-width painted bands.
    face(key+".infill","observedKamskayaRedBrickField","russet",x-w*.88,x-w*.47,y+.05,y+.96,.009);
    inset(key,"smokeGlass",x,w,y,y+1.12,"frame",w>1.3?3:2);
   }
  } else if(i===c.wallMap["1"]){
   // The oblique south view exposes just two slim sash stacks on the return.
   for(const [f,y] of [1.09,3.56,6.02].entries())for(const [j,t] of [.21,.78].entries())
    inset("return"+f+"-"+j,"smokeGlass",len*t,.50,y,y+1.04,"frame",1);
  }
 });
}