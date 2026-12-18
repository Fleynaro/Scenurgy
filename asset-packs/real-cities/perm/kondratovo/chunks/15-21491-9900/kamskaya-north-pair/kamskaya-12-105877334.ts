import type {Survey,XZ} from "../../../../../construction/observed-model";
import {wallFrame,type SourceShell} from "../kamskaya-south-frontages/facade-frame";
import {drawNorthPairRoof,kamskayaNorthPairEvidence} from "./source";

const c=kamskayaNorthPairEvidence.groups["105877334"];

export function drawKamskayaTwelve(d:Survey,g:SourceShell,o:XZ):boolean{
 if(g.walls.length!==8||!g.tops.length||g.walls.some(([lo,hi])=>lo!==0||hi!==6)||g.plans.length)return false;
 const k="kondratovo.kamskaya.b105877334";
 const north=[.073,.155,.249,.349,.463,.586,.681,.778,.897,.945];
 for(const [i,s] of g.walls.entries()){
  const f=wallFrame(d,k+".wall"+i,s,o),{face,inset,len,at,u,n}=f;
  face("plinth","observedKamskayaPaintedBase","baseGray",0,len,0,.52);
  face("white-plaster","observedKamskayaWhiteRender","chalk",0,len,.52,c.eave-.105);
  face("gutter-fascia","observedKamskayaGrayGutter","weatheredAnthraciteRoof",0,len,c.eave-.105,c.eave);
  if(!c.verifiedWalls.includes(i))continue;
  const big=i===c.wallMap["6"],east=i===c.wallMap["0"];
  const stations=big?north:east?[.073,.144,.247,.385,.494,.585,.722,.85,.946]:[.22,.55,.78];
  const seams=big?[.17,.493,.81]:east?[.22,.63]:[.385];
  for(const t of seams)face("gray-facade-pier","observedKamskayaPlasterPier","baseGray",t*len-.24,t*len+.24,.52,c.eave-.11,.012);
  for(const [j,t] of stations.entries()){
   const x=t*len,width=(j%3===0?1.38:j%4===0?.85:1.04);
   const glass=j%4===0?"glass2":"smokeGlass";
   if(d.lod!=="far"){
    inset("upper"+j,glass,x,width,2.97,4.02,"frame",j%3===0?3:2);
    inset("lower"+j,glass,x,width,1.08,2.08,"frame",j%3===0?3:2);
    if(d.lod==="near")face("upper-sill","observedKamskayaWindowSill","sill",x-width*.55,x+width*.55,2.918,2.97,.024);
   }
  }
  if(i===c.wallMap["4"]&&d.lod!=="far"){
   // Only the one shallow, visible balcony on the short west face is given relief.
   const a=len*.55,b=at(a,2.83,.183);
   d.box(k+".west-balcony-slab","observedKamskayaBalconySlab","sill",b,u,n,1.84,.12,.43);
   d.box(k+".west-balcony-face","observedKamskayaBalconyFacing","chalk",at(a,3.105,.398),u,n,1.78,.44,.049);
   for(const e of [-.86,.86])d.box(k+".west-balcony-return","observedKamskayaBalconyFacing","chalk",at(a+e,3.105,.194),u,n,.047,.44,.43);
  }
  // No entrance is matched to this registered shell; no schematic door is added.
 }
 drawNorthPairRoof(d,k,c,o,"fadedZincRoof");
 return true;
}
