import type {WestKamskayaFrontageProfile} from "./index";

/** This middle section is distinct from the first siding and slate houses.
 * Only visible features accepted from multiple public MapToGame angles.
 * The visible eaves and attic guides set proportions, not surveyed heights. */
export const middleWestKamskayaFrontages=[
 {id:"1580153704",row:875,stations:[1759222597,1759222600,1759222593],front:1,ridgeAt:.37,peak:6,eave:3.64,
  frontInk:"rust",sideInk:"rust",gableInk:"rust",roof:"weatheredAnthraciteRoof",
  openings:[{u:.145,y:3.97,w:.92,h:1.04,kind:"window"},{u:.325,y:4.06,w:1.02,h:1.04,kind:"window"},
   {u:.51,y:4.04,w:1.04,h:1.04,kind:"window"},{u:.15,y:1.81,w:1.14,h:1.14,kind:"window"},
   {u:.49,y:1.78,w:1.55,h:1.17,kind:"window"},{u:.821,y:1.70,w:3.71,h:2.16,kind:"porch"}]},
 {id:"1580153724",row:864,stations:[1759222588,1759222584],front:2,detailWall:1,detailFrame:"black",peak:6,eave:3.12,
  frontInk:"chalk",sideInk:"chalk",gableInk:"storefrontGreen",roof:"roof",
  openings:[{u:.43,y:1.98,w:.70,h:1.25,kind:"window"},{u:.64,y:1.97,w:.68,h:1.23,kind:"window"}]},
 {id:"1580153754",row:884,stations:[1759222588,1759222584],front:2,detailWall:1,detailFrame:"black",ridgeAt:.68,peak:6,eave:3.30,
  frontInk:"creamSlat",sideInk:"creamSlat",gableInk:"shopWalnut",roof:"brownSlateRoof",
  openings:[{u:.57,y:1.97,w:.68,h:1.27,kind:"window"}]},
 {id:"1580153764",row:891,stations:[1759222577,1759222584],front:2,peak:6,eave:2.95,
  frontInk:"observedLarch",sideInk:"observedLarch",gableInk:"observedLarch",roof:"darkBlue",bend:{run:.62,rise:.69},
  openings:[{u:.34,y:4.11,w:.77,h:1.03,kind:"window"},{u:.65,y:4.07,w:.79,h:1.03,kind:"window"}]},
] as const satisfies readonly WestKamskayaFrontageProfile[];
