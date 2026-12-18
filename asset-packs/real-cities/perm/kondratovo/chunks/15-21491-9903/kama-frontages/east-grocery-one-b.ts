import source from "./east-grocery-one-b.source.json";
import {photoShowcase} from "./photo-showcase";
import {observedFrontage,sign,windows,type FrontWall,type VerifiedSource} from "../../../construction/observed-frontage";
/** Separately framed dark half of the same low unit. Only the opaque stock,
 * glazing and frame positions are transferred; they do not carry the
 * original advertising designs or any interior contents. */
function shadowCounter(w:FrontWall){
 w.wall("shadowCladding","paintedMetalShopFront","shopWalnut",10.05,w.length-.015,.46,2.85,.021);
 w.wall("shadowFascia","darkMetalStorefrontBand","shopCharcoal",10.05,w.length-.015,2.27,2.75,.101);
 photoShowcase(w,{id:"shadowWideDisplay",left:10.28,right:13.08,bottom:.31,top:2.23,panes:3,
  frame:"shopCharcoal",lights:["smokeGlass","glass2","smokeGlass"],lower:{height:.66,paints:["deepBrick"]},transom:1.91});
 photoShowcase(w,{id:"shadowNarrowDisplay",left:13.32,right:14.42,bottom:.42,top:2.20,panes:1,
  frame:"shopCharcoal",lights:["glass2"],lower:{height:.81,paints:["darkBrick"]}});
 photoShowcase(w,{id:"shadowGlazedLeaf",left:14.64,right:16.25,bottom:.10,top:2.23,panes:2,
  frame:"shopCharcoal",lights:["glass2","smokeGlass"],transom:1.88});
 photoShowcase(w,{id:"shadowEndDisplay",left:16.66,right:18.87,bottom:.32,top:2.23,panes:3,
  frame:"shopCharcoal",lights:["glass2","smokeGlass"],lower:{height:.67,paints:["darkBrick","shopWalnut"]}});
 if(w.lod!=="far"){
  for(const [i,u] of [10.14,13.22,14.53,16.47,19.05].entries())
   w.wall("shadowJoint"+i,"darkCladdingJoint","deepBrick",u-.013,u+.013,.48,2.22,.024);
 }
}

/** The photographed green-fronted market and dark adjoining counter share one irregular source outline. */
export const eastGroceryOneB=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово • Вкус Востока, 1Б",category:"Магазины",
 description:"Павильон 1Б со ступенчатым планом: тёмный фасад, разделитель из светлой облицовки, широкая зелёная лента окон.",
 witnesses:["1408447664_649013880_23_1759222390","1408449591_649016249_23_1759222386","1408450235_649012971_23_1759224409","1408445624_649011477_23_1759222393"],
 mainInk:"shopWalnut",base:"door",roof:"roof",
 draw(w,mode){
  const l=w.length;
  w.wall("darkRoofLip","parapet","darkBrick",0,l,2.77,3,.043);
  if(mode==="panorama"&&w.edge===0){
   w.wall("closedEndCladding","opaqueSiding","shopWalnut",.012,l-.012,.45,2.75,.016);
   w.wall("horizontalSidingLap","metalSidingLap","deepBrick",.014,l-.014,1.89,1.929,.029);
   if(w.lod!=="far")w.wall("endProtectiveSkirt","metalBaseChannel","shopCharcoal",.023,l-.023,.19,.284,.037);
  }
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
  if(mode==="panorama"){shadowCounter(w);return;}
  windows(w,"smallWindowA",l*.56,l*.66,.51,2.07,1,"glass2","shopWalnut");
  windows(w,"publicGlassLeaf",l*.68,l*.78,.11,2.13,1,"glass2","shopCharcoal");
  windows(w,"smallWindowB",l*.81,l*.94,.51,2.07,2,"glass2","shopWalnut");
  if(mode==="archive"&&w.lod==="near")for(let j=0;j<6;j++){
   const u=l*(.075+j*.059);
   w.wall("warmDisplayStock"+j,"opaqueDisplayBack","honey",u,u+l*.041,.45,.61,.088);
  }
 }
});
