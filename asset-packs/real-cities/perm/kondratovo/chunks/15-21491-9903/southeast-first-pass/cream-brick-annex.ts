import input from "./cream-brick-annex.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

/** Individually owned public exterior; source geometry is in the common centimetre ENU frame. */
export const creamBrickAnnex=observedFrontage(input as unknown as VerifiedSource,{
 heading:"Кирпичное строение · юго-восток",category:"Дома",
 description:"Светлая кирпичная кладка, голубые панели и тёмный свес видны на двух наружных видах. Назначение не подтверждено.",
 witnesses:["1408446745_649031036_23_1691909273", "1408445158_649030902_23_1691909268"], mainInk:"pale",base:"stone",roof:"roof",
 draw(w,mode){
  if(mode==="archive")return;

  w.solid("darkOverhang","weatheredRoofFascia","roof",w.length/2,w.top-.12,w.length-.015,.22,.11);
  if(w.edge!==0&&w.edge!==1)return;
  // Flat painted surfaces only: the source did not provide any entrance record for this structure.
  const pairs=w.edge===1?2:1;for(let i=0;i<pairs;i++){
   const u=(i+.52)*w.length/pairs,width=Math.min(1.48,w.length*.21);
   w.wall("bluePanel"+i,"paintedExteriorPanel","darkBlue",u-width/2,u+width/2,.12,2.24,.037);
   if(w.lod!=="far")w.wall("paintedLine"+i,"panelFold","zinc",u-.019,u+.019,.12,2.24,.044);
  }
 }
});
