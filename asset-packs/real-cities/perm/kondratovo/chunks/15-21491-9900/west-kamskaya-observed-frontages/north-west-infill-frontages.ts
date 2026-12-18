import type {WestKamskayaFrontageProfile} from "./index";

/** More of the older cottages on the same road, matched from two different
 * public station bearings. Lower walls hiding behind fences and the sides
 * behind trees are not interpreted as doors or bays. */
export const northWestKamskayaInfillFrontages=[
 {id:"1580153634",row:783,stations:[1759222608,1759222612,1759222604],front:0,detailWall:1,peak:6,eave:3.30,
  frontInk:"shopWalnut",sideInk:"observedLarch",gableInk:"shopWalnut",roof:"roof",roofTrim:"shopWalnut",
  openings:[{u:.26,y:2.55,w:.83,h:.48,kind:"window",frame:"shopWalnut"},
    {u:.54,y:2.54,w:.90,h:.52,kind:"window",frame:"shopWalnut"}]},
 {id:"1580153714",row:872,stations:[1759222593,1759222597],front:0,detailWall:1,peak:6,eave:3.21,
  frontInk:"shopWalnut",sideInk:"observedLarch",gableInk:"shopWalnut",roof:"brownSlateRoof",roofTrim:"shopWalnut",
  openings:[{u:.43,y:2.02,w:.95,h:1.04,kind:"window",frame:"civicBlue"},
    {u:.69,y:2.02,w:.88,h:1.02,kind:"window",frame:"civicBlue"}]},
 {id:"3115222937",row:889,stations:[1759222581,1759222584],front:5,peak:6,eave:2.51,
  frontInk:"observedLarch",sideInk:"shopWalnut",gableInk:"weatheredGreenRoof",roof:"roof",roofAcross:"fadedZincRoof",roofTrim:"shopWalnut",
  openings:[]},
 {id:"3115219367",row:890,stations:[1759222581,1759222577],front:5,peak:6,eave:2.96,
  frontInk:"shopWalnut",sideInk:"shopWalnut",gableInk:"baseGray",roof:"weatheredAnthraciteRoof",
  bend:{run:.53,rise:.76},openings:[{u:.53,y:4.08,w:.46,h:.56,kind:"window",frame:"baseGray"}]},
] as const satisfies readonly WestKamskayaFrontageProfile[];
