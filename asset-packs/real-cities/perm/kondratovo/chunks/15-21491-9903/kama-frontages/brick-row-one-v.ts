import source from "./brick-row-one-v.source.json";
import {photoShowcase} from "./photo-showcase";
import {observedFrontage,sign,windows,type VerifiedSource} from "../../../construction/observed-frontage";
/** The two connected shop bands face the actual Kamaskaya street edge, not the site boundary. */
export const brickRowOneV=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово • аптечный ряд 1В",category:"Магазины",
 description:"Красный кирпичный ряд на Камской: зелёная аптечная секция, соседнее кафе, тёмные вставки и застеклённый вход.",
 witnesses:["1408445624_649011477_23_1759222393","1408447664_649013880_23_1759222390","1408444037_649010927_23_1759224098","1408443434_649008985_23_1759222397"],
 mainInk:"russet",base:"baseGray",roof:"roof",
 draw(w,mode){
  const l=w.length;
  w.wall("brickLintel","brickCourse","deepBrick",0,l,2.67,2.98,.052);
  if(mode==="panorama"&&w.edge===5){
   // The clearly visible brick return has three squat, horizontally divided
   // windows. They begin above the base; a continuous sheet of tinted glass
   // would falsely erase the brick and the dark joints between openings.
   for(const [i,c] of [.107,.206,.305].entries()){
    photoShowcase(w,{id:"brickRetailBay"+i,left:l*(c-.038),right:l*(c+.038),bottom:.68,top:2.35,panes:1,
     frame:"shopCharcoal",lights:["smokeGlass","glass2"],transom:1.97,
     lattice:{panes:8,top:1.95,ink:"zinc"}});
   }
   photoShowcase(w,{id:"cornerVestibule",left:l*.417,right:l*.653,bottom:.12,top:2.27,panes:4,
    frame:"shopWalnut",lights:["glass2","smokeGlass","glass"],transom:1.90});
   for(const [i,c] of [.755,.838].entries()){
    photoShowcase(w,{id:"pharmacyPanel"+i,left:l*(c-.034),right:l*(c+.034),bottom:.67,top:2.05,panes:1,
      frame:"shopCharcoal",lights:["smokeGlass"],lower:{height:1.60,paints:[i===0?"storefrontGreen":"honey"]}});
   }
   w.wall("pharmacyBand","storefrontBand","shopCharcoal",l*.585,l*.948,2.41,2.79,.074);
   sign(w,"pharmacyCaption","АПТЕКА",l*.765,2.47,l*.315,.25,"faceGreen");
   sign(w,"retailCaption","МАГАЗИН",l*.206,2.49,l*.32,.26,"white");
   w.solid("entryLip","entranceCanopy","shopCharcoal",l*.530,2.35,2.65,.13,.39);
   w.solid("crossTall","displayCross","storefrontGreen",l*.72,3.05,.085,.47,.069);
   w.solid("crossBar","displayCross","storefrontGreen",l*.72,3.05,.48,.084,.069);
  }else if(w.edge===5||w.edge===3){
   const pharmacy=w.edge===5;
   const tint=pharmacy?"faceGreen":"shopCharcoal";
   w.wall("fascia","storefrontBand",tint,l*.06,l*.94,2.44,2.88,.074);
   const glyph=pharmacy?"АПТЕКА":"КАФЕ";sign(w,"activity",glyph,l*.63,2.55,l*.46,.25,"white");
   for(const [j,x] of [.12,.27,.43,.66,.83].entries()){
    const face=j===2, half=Math.min(1.18,l*.065);
    windows(w,"shopGlass"+j,l*x-half,l*x+half,face?.15:.51,2.25,3,j%2?"glass":"glass2","shopWalnut");
    if(w.lod==="near"&&!pharmacy&&!face)
     for(let k=1;k<7;k++){const p=l*x-half+2*half*k/7;w.wall("grille"+j+"."+k,"publicWindowGrid","zinc",p-.015,p+.015,.55,2.15,.081);}
   }
   w.solid("entryLip","entranceCanopy","shopCharcoal",l*.43,2.35,2.65,.13,.39);
   if(pharmacy){
    const x=l*.25;w.solid("crossTall","displayCross","faceGreen",x,3.05,.085,.47,.069);
    w.solid("crossBar","displayCross","faceGreen",x,3.05,.48,.084,.069);
   }
  }else if(w.edge===2){
   w.wall("cafeReturn","storefrontBand","shopCharcoal",.20,l*.75,2.35,2.73,.06);
   sign(w,"outdoorCafe","КАФЕ",l*.40,2.44,l*.62,.21,"white");
  }else if(w.edge===1||w.edge===7){
   for(const [j,a] of [.28,.62].entries())windows(w,"rearPane"+j,l*a-.59,l*a+.59,.86,1.97,2,"glass2","shopWalnut");
  }
 }
});
