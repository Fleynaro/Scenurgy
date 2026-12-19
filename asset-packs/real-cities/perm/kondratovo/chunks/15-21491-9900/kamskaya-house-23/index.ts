import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {wallFrame,type SourceShell} from "../kamskaya-south-frontages/facade-frame";
import receipt from "./house.generated.json";

export const kamskayaHouse23Evidence=receipt;
const p=receipt.groups["4178889903"];

export function drawKamskayaHouse23(d:Survey,id:string,g:SourceShell,o:XZ):boolean{
 if(id!=="4178889903"||g.walls.length!==4||!g.tops.length||g.walls.some(([lo,hi])=>lo!==0||hi!==3)||g.plans.length)return false;
 const k="kondratovo.kamskaya.b"+id;
 for(const [i,s] of g.walls.entries()){
  const w=wallFrame(d,k+".wall"+i,s,o),{face,inset,len,at,u,n,normal}=w;
  face("plinth","observedKamskayaTwentyThreePlinth","panelConcrete",0,len,0,.25);
  face("fascia","observedKamskayaTwentyThreeFascia","weatheredAnthraciteRoof",0,len,p.eave-.13,p.eave);
  if(i!==p.streetWall){
   face("body","observedKamskayaTwentyThreeMasonry","deepBrick",0,len,.25,p.eave-.13);
   continue;
  }
  const a=len*.236,b=len*.51,y=2.74,Y=4.83,tag=k+".street-loggia";
  // A true recessed opening, not dark glazing painted on the plane. The blank
  // back/reveal is deliberately neutral where the recess is occluded.
  face("below","observedKamskayaTwentyThreeMasonry","deepBrick",0,len,.25,y);
  face("above","observedKamskayaTwentyThreeMasonry","deepBrick",0,len,Y,p.eave-.13);
  face("left","observedKamskayaTwentyThreeMasonry","deepBrick",0,a,y,Y);
  face("right","observedKamskayaTwentyThreeMasonry","deepBrick",b,len,y,Y);
  face("recessed-back","observedKamskayaTwentyThreeLoggiaBack","darkBrick",a,b,y,Y,-.80);
  d.quad(tag+".floor","observedKamskayaTwentyThreeLoggiaFloor","courtyardPaver",at(a,y,-.8),at(b,y,-.8),at(b,y),at(a,y),[0,1,0]);
  d.quad(tag+".ceiling","observedKamskayaTwentyThreeLoggiaCeiling","umber",at(a,Y,-.8),at(b,Y,-.8),at(b,Y),at(a,Y),[0,-1,0]);
  for(const [j,t] of [a,b].entries())
   d.quad(tag+".jamb"+j,"observedKamskayaTwentyThreeLoggiaJamb","warmBand",at(t,y,-.8),at(t,y),at(t,Y),at(t,Y),[j===0?u[0]:-u[0],0,j===0?u[1]:-u[1]]);
  // One public-facing striped masonry bay, not a full-building texture wrap.
  for(let f=0;f<7;f++){
   const h=.36+f*.304;
   face("stone-course"+f,"observedKamskayaTwentyThreeCreamMasonryCourse","sill",0,b,h,h+.141,.012);
  }
  for(const [j,t] of [a,b].entries()){
   d.box(tag+".pier"+j,"observedKamskayaTwentyThreeCreamMasonryPier","sill",at(t,2.638,.025),u,n,.252,4.52,.092);
   if(d.lod==="near"&&j===1)for(let f=0;f<10;f++){
    const h=.42+f*.434;
    face("pier-joint"+f,"observedKamskayaTwentyThreePierJoint","warmBand",t-.124,t+.124,h,h+.034,.075);
   }
  }
  d.quad(tag+".slab-edge","observedKamskayaTwentyThreeBalconyEdge","sill",at(a-.16,y-.15,.106),at(b+.16,y-.15,.106),at(b+.16,y,.106),at(a-.16,y,.106),normal);
  if(d.lod!=="far"){
   const center=(a+b)/2;
   for(const [j,h] of [y+.12,y+.83].entries())
    d.box(tag+".rail"+j,"observedKamskayaTwentyThreeMetalRail","shopCharcoal",at(center,h,-.074),u,n,b-a-.22,.049,.043);
   if(d.lod==="near")for(let j=1;j<8;j++){
    const t=a+(b-a)*j/8;
    d.box(tag+".rail-post"+j,"observedKamskayaTwentyThreeMetalRail","shopCharcoal",at(t,y+.455,-.074),u,n,.028,.70,.033);
   }
   for(const [j,t] of [.168,.646].entries())for(const [f,h] of [.95,3.37].entries())
    inset("stable-window"+j+"-"+f,"smokeGlass",t*len,j===0?.85:1.04,h,h+1.02,"warmBand",2);
  }
 }
 for(const [a,b,c] of p.roofTriangles){
  if(!a||!b||!c)throw Error("Invalid Kamskaya no. 23 cap");
  const point=([x,z,y]:readonly number[]):XYZ=>[x!-o[0],y!,z!-o[1]];
  d.tri(k+".roof","observedKamskayaTwentyThreeHippedRoof","weatheredAnthraciteRoof",point(a),point(b),point(c),[0,1,0]);
 }
 return true;
}