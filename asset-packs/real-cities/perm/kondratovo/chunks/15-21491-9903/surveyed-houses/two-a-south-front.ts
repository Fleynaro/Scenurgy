import type {Ink} from "../../../../../construction/observed-model";
import {bank,field} from "../../../construction/registered-openings";
import type {ReviewedWall} from "../../../construction/surveyed-house";

export const twoASouthStations=["1408439157_649011657_23_1759224109","1408442277_649011870_23_1759224104",
 "1408436055_649011433_23_1759224116"] as const;
const galleryHeights=[5.51,8.37,11.25,14.09,16.98,19.85,22.71,25.52,28.04] as const;
const glazings=["glass2","skyGlass","smokeGlass","glass","curtain"] as const;

/** The southern outer face is about 31 m. Three September 2025 public
 * perspectives put the large, continuously supported group within
 * 0.40–0.88 of that already surveyed wall; the other half has small
 * conventional windows plus one slim light toward the dark corner.
 * These are observed proportions on the existing mass, not a new roof,
 * ground level, mapped entry, or guessed window on a concealed face. */
export function twoASouthFront(w:ReviewedWall):number{
 const L=w.length;
 if(L<19)return 0;
 const a=L*.403,b=L*.884,dept=.59;
 field(w,"cultureBuffField","warmBrick",0,L,w.plinth,w.h);
 field(w,"cultureEastDarkPier","deepBrick",0,L*.055,3.54,w.h,.047);
 field(w,"cultureEaveShadow","darkBrick",.01,L-.01,w.h-.36,w.h-.045,.044);
 field(w,"cultureDarkPodium","deepBrick",0,L,w.plinth,3.56,.040);
 for(const [i,y] of [1.17,1.74,2.31,2.88,3.41].entries())
  field(w,"culturePodiumStripe."+i,"warmBand",.013,L-.013,y,y+.064,.049);
 if(w.lod!=="far"){
  w.box("culturePodiumCrown","metalColorBreak","darkBrick",L/2,3.61,L-.02,.114,.12);
 }

 let count=0;
 for(const [row,y] of galleryHeights.entries()){
  const top=y-.703,low=top-.58;
  if(w.showAt((a+b)/2,y)){
   // One continuous apron unites the long individual window groups.
   // Give it a genuinely projecting section instead of a long tinted decal.
   const apron:Ink=row>=7?"warmBand":"warmBrick";
   if(w.lod==="far")w.rect("cultureApron."+row,"continuousBrickApron",apron,a,b,low,top,dept);
   else w.box("cultureApron."+row,"continuousBrickApron",apron,(a+b)/2,(top+low)/2,b-a,.58,dept);
   const seams=[0,.319,.682,1] as const;
   for(let i=0;i<3;i++){
    const left=a+(b-a)*seams[i]!+.036,right=a+(b-a)*seams[i+1]!-.036;
    const id="cultureGallery."+row+"."+i;
    if(w.lod==="far"){
     // Really distant glazing retains its projection plane while the two
     // large lights no longer have an expensive detailed sash assembly.
     w.rect(id+".casing","glazedLoggia","frame",left,right,y-.695,y+.695,dept);
     for(let k=0;k<2;k++){
      const span=(right-left)/2;
      w.rect(id+".pane."+k,"windowPane",glazings[(i+row+k)%glazings.length]!,
        left+span*k+.041,left+span*(k+1)-.041,y-.624,y+.633,dept+.012);
     }
     count++;
    }else count+=bank(w,{id,centre:(left+right)/2,width:right-left,centreY:y,
     height:1.39,depth:dept,panes:i===1?8:7,surround:"frame",glass:glazings});
   }
  }
  // Solid piers separate the projecting bank from three narrow window
  // columns. No duplicated pattern reaches into the reviewed grey return.
  for(const [column,t] of [.164,.256,.343,.943].entries()){
   count+=bank(w,{id:"culturePlainSash."+column+"."+row,centre:L*t,width:column===3?1.13:1.31,
     centreY:y-.11,height:1.35,panes:2,glass:glazings});
  }
  count+=bank(w,{id:"cultureCornerLight."+row,centre:L*.084,width:1.45,centreY:y-.02,height:1.29,
   depth:.27,panes:3,surround:"frame",glass:glazings});
 }
 // A few broad exterior public display lights which remain visible from both
 // directions. The existing door anchors remain the only actual entrances.
 for(const [i,[t,width]] of ([[.165,1.48],[.318,2.32],[.487,1.99],[.785,1.62],[.897,1.59]] as const).entries()){
  count+=bank(w,{id:"cultureShopLight."+i,centre:L*t,width,centreY:2.22,height:1.32,
   panes:i===1||i===2?3:2,surround:"frame",glass:glazings});
 }
 return count;
}
