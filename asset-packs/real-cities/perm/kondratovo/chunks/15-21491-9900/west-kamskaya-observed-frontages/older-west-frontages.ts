import type {WestKamskayaFrontageProfile} from "./index";

/** Four neighboring pitched silhouettes from repeated public views. Two
 * partially hidden working elevations are deliberately kept without openings. */
export const olderWestKamskayaFrontages=[
 {id:"1580153834",row:895,stations:[1759222577,1759222581,1759222574],front:1,peak:6,eave:3.26,
  frontInk:"shopWalnut",sideInk:"shopWalnut",gableInk:"shopWalnut",roof:"fadedZincRoof",
  openings:[{u:.52,y:4.03,w:.69,h:.81,kind:"window"}]},
 {id:"2048328230",row:897,stations:[1759222577,1759222574],front:2,peak:5,eave:1.81,
  frontInk:"honey",sideInk:"honey",gableInk:"shopWalnut",roof:"brownSlateRoof",
  openings:[{u:.50,y:3.18,w:.56,h:.71,kind:"window"}]},
 {id:"3115223377",row:887,stations:[1759222584,1759222588,1759222581],front:3,peak:6,eave:2.79,
  frontInk:"panelConcrete",sideInk:"panelConcrete",gableInk:"shopWalnut",roof:"fadedZincRoof",
  bend:{run:.59,rise:.33},openings:[]},
 {id:"3115223087",row:878,stations:[1759222584,1759222581,1759222588],front:2,peak:6,eave:2.90,
  frontInk:"baseGray",sideInk:"shopWalnut",gableInk:"baseGray",roof:"agedBrownRibbedMetal",
  bend:{run:.56,rise:.78},openings:[]},
] as const satisfies readonly WestKamskayaFrontageProfile[];
