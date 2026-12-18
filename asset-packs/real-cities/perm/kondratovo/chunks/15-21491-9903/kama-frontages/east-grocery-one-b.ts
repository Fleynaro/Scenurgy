import source from "./east-grocery-one-b.source.json";
import {photoShowcase} from "./photo-showcase";
import {observedFrontage,sign,windows,type VerifiedSource} from "../../../construction/observed-frontage";
/** The photographed green-fronted market and dark adjoining counter share one irregular source outline. */
export const eastGroceryOneB=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово • Вкус Востока, 1Б",category:"Магазины",
 description:"Павильон 1Б со ступенчатым планом: тёмный фасад, разделитель из светлой облицовки, широкая зелёная лента окон.",
 witnesses:["1408447664_649013880_23_1759222390","1408449591_649016249_23_1759222386","1408450235_649012971_23_1759224409","1408445624_649011477_23_1759222393"],
 mainInk:"shopWalnut",base:"door",roof:"roof",
 draw(w,mode){
  const l=w.length;
  w.wall("darkRoofLip","parapet","darkBrick",0,l,2.77,3,.043);
  if(w.edge!==5)return;
  w.wall("creamDivider","claddingStrip","creamSlat",l*.48,l*.52,.20,2.88,.070);
  if(mode==="panorama"){
   // The dark counter around the corner stays opaque. On this side the
   // green upper cards and the low, warm display boards continue across
   // the seven framed panes, separated by their real black sash lines.
   photoShowcase(w,{id:"pantryRibbon",left:l*.045,right:l*.443,bottom:.24,top:2.25,panes:7,
    frame:"shopCharcoal",lights:["smokeGlass","glass2","smokeGlass","glass"],
    lower:{height:.79,paints:["warmBand","terra","honey","warmBand","rust","storefrontGreen","honey"]},
    header:{height:1.95,paints:["storefrontGreen"]}});
  }else{
   windows(w,"largePantry",l*.07,l*.44,.43,2.12,5,"smokeGlass","shopCharcoal");
   w.wall("greenBand","publicShopBand","faceGreen",l*.07,l*.44,1.98,2.22,.086);
  }
  sign(w,"eastCaption","ВКУС ВОСТОКА",l*.255,2.39,l*.36,.25,"white");
  windows(w,"smallWindowA",l*.56,l*.66,.51,2.07,1,"glass2","shopWalnut");
  windows(w,"publicGlassLeaf",l*.68,l*.78,.11,2.13,1,"glass2","shopCharcoal");
  windows(w,"smallWindowB",l*.81,l*.94,.51,2.07,2,"glass2","shopWalnut");
  if(mode==="archive"&&w.lod==="near")for(let j=0;j<6;j++){
   const u=l*(.075+j*.059);
   w.wall("warmDisplayStock"+j,"opaqueDisplayBack","honey",u,u+l*.041,.45,.61,.088);
  }
 }
});
