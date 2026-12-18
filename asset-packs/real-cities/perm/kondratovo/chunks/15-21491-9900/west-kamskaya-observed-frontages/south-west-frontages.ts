import type {WestKamskayaFrontageProfile} from "./index";

/** Archive layout and maximum height stay fixed. Only the elevations
 * distinguished in two public angles are dressed; no fenced yard or obscured
 * side is interpreted. The projecting canopy and roof chimneys are omitted
 * rather than extrapolated outside the source envelope. */
export const southWestKamskayaFrontages=[
 {id:"2048327700",row:1201,stations:[1759222570,1759222565],front:0,peak:5,eave:3.18,
  frontInk:"creamSlat",sideInk:"creamSlat",gableInk:"darkBlue",roof:"weatheredTealRoof",
  wallBands:[{wall:0,top:1.04,ink:"russet"},{wall:0,top:1.17,ink:"weatheredGreenRoof"}],
  openings:[{u:.52,y:2.20,w:.78,h:1.12,kind:"window",frame:"weatheredGreenRoof"},
   {u:.49,y:4.08,w:.40,h:.42,kind:"window",frame:"weatheredGreenRoof"}]},
 {id:"1580153924",row:1202,stations:[1759222562,1759222565,1759222559],front:1,peak:6,eave:3.36,
  frontInk:"balconyBrick",sideInk:"balconyBrick",gableInk:"balconyBrick",roof:"wineSheetRoof",roofTrim:"agedBrownRibbedMetal",frontQuoins:"warmBand",clipGable:{rise:.78,runM:1.18},
  openings:[{u:.52,y:4.35,w:1.53,h:1.24,kind:"window",frame:"frame",lights:3},
   {wall:0,u:.35,y:1.97,w:1.12,h:1.15,kind:"window",frame:"warmBrick"},
   {wall:0,u:.68,y:2.00,w:1.02,h:1.21,kind:"window",frame:"warmBrick"},
   {wall:2,u:.47,y:1.94,w:.73,h:1.16,kind:"window",frame:"warmBrick"}]},
 {id:"1580153874",row:1209,stations:[1759222574,1759222570,1759222577],front:1,peak:6,eave:3.63,
  frontInk:"rust",sideInk:"russet",gableInk:"rust",roof:"marketWarmFascia",roofTrim:"warmBand",frontQuoins:"warmBand",
  openings:[{u:.36,y:3.08,w:1.34,h:1.21,kind:"window",frame:"warmBrick"},
   {u:.64,y:3.05,w:1.30,h:1.23,kind:"window",frame:"warmBrick"},
   {u:.50,y:5.09,w:.45,h:.40,kind:"vent",frame:"warmBrick"}]},
] as const satisfies readonly WestKamskayaFrontageProfile[];
