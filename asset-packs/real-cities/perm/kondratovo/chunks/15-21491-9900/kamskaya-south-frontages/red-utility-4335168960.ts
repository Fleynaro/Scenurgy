import type {Survey,XZ} from "../../../../../construction/observed-model";
import {paintSourceShell,type SourceShell} from "./facade-frame";

export const southKamskayaRedUtility={id:"4335168960",row:1411,stations:[1759222487,1759222491,1691907717,1691907719],
 observedWall:0} as const;

export function drawSouthKamskayaRedUtility(s:Survey,g:SourceShell,o:XZ):boolean{
 const p=southKamskayaRedUtility;
 return paintSourceShell(s,"kondratovo.kamskaya.red-low-roof.b"+p.id,g,o,4,2,"fadedZincRoof",(f,i)=>{
  // The recurring low burgundy strip falls beneath the same long, pale roof
  // edge from both sides of the street. The lower wall is hidden by cars and
  // vegetation, so there is no door, private gate or access geometry.
  f.face("sill","archivedKamskayaSideWall","baseGray",0,f.len,0,.40);
  f.face("siding","observedKamskayaBurgundySiding",i===p.observedWall?"marketRoseFascia":"baseGray",0,f.len,.40,1.89);
  f.face("roof-profile","observedKamskayaLowMetalEdge","fadedZincRoof",0,f.len,1.89,2);
 });
}
