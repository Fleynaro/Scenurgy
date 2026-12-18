import type {Survey,XZ} from "../../../../../construction/observed-model";
import type {SourceShell} from "../kamskaya-south-frontages/facade-frame";
import {kamskayaWestRowEvidence,paintWestRow} from "./row-frame";

const c=kamskayaWestRowEvidence.groups["105857809"];
const bays=[.057,.132,.209,.286,.354,.432,.509,.592,.674,.756,.826,.906,.957];
const balconies=[{bay:3,lower:"chalk",upper:"baseGray"},{bay:8,lower:"shopWalnut",upper:"chalk"}] as const;

export function drawKamskayaTwentyOne(d:Survey,g:SourceShell,o:XZ):boolean{
 return paintWestRow(d,g,c,o,"fadedZincRoof","pale",(k,{face,inset,at,u,n,len},i)=>{
  if(i!==c.streetWall||d.lod==="far")return;
  for(const [f,y] of [1.02,3.49,5.91].entries())for(const [j,t] of bays.entries()){
   const x=t*len,w=(j===2||j===6||j===9||j===11)?1.78:1.05;
   if(f&&balconies.some(b=>b.bay===j))continue;
   inset("sash"+f+"-"+j,j%4===0?"glass2":"smokeGlass",x,w,y,y+1.04,"frame",w>1.4?3:2);
  }
  // Distinct stacks of closed balconies; the two caps share the original facade rhythm.
  for(const b of balconies)for(const [f,y] of [3.00,5.43].entries()){
   const x=bays[b.bay]!*len,tag=k+".street-balcony"+b.bay+"-"+f;
   const panel=f?b.upper:b.lower;
   d.box(tag+".slab","observedKamskayaBalconySlab","panelConcrete",at(x,y,.31),u,n,2.61,.12,.66);
   d.box(tag+".panel","observedKamskayaBalconyShallowPanel",panel,at(x,y+.31,.613),u,n,2.50,.52,.057);
   d.box(tag+".window","observedKamskayaBalconyWindow","smokeGlass",at(x,y+.945,.623),u,n,2.47,.76,.045);
   for(const [j,t] of [-1.23,1.23].entries())
    d.box(tag+".return"+j,"observedKamskayaBalconyReturn",panel,at(x+t,y+.67,.307),u,n,.054,1.27,.62);
   if(d.lod==="near"){
    d.box(tag+".header","observedKamskayaBalconyHeader","frame",at(x,y+1.335,.651),u,n,2.49,.045,.023);
    for(const [j,t] of [-.815,0,.815].entries())
     d.box(tag+".frame"+j,"observedKamskayaBalconyMullion","frame",at(x+t,y+.948,.648),u,n,.043,.76,.024);
   }
   face("slab-course"+b.bay+"-"+f,"observedKamskayaBalconyMount","sill",x-1.3,x+1.3,y-.06,y+.06,.011);
  }
 });
}