import type { AssetConstruction } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { count, finishes, lighting, metres, scalar, stone, surface, symbol, timber, tint, toggle, type Spec } from "../workshop/controls";
import type { Fixture } from "../workshop/fixture";
import { inlays } from "../workshop/lighting";
import { register } from "../workshop/provider";
import { composeArena, layout } from "./geometry";
import { ArenaFixture } from "./skin";

export { bumperRoles, bumperSubstances } from "./skin";

/** Independent controls, rather than preset-exclusive geometry. The front
 * lip is guaranteed by the same constrained plan at all settings. */
const controls = {
  width: metres("Pavilion width",15.8,14,18),
  depth: metres("Pavilion depth",11.4,10.6,13),
  entryWidth: metres("Clear boarding mouth",2.65,2.65,3.2),
  corner: metres("Circuit corner radius",1.75,1.28,2.6),
  headroom: metres("Open eave height",4.18,3.82,4.9),
  rise: metres("Curve over the eave",1.04,.76,1.48),
  bays: count("Roof fabric bays",8,6,10),
  cars: count("Parked bumper cars",8,3,10),
  carScale: scalar("Car shell scale",1,.88,1.10),
  seed: count("Station and paint seed",37,1,9999),
  backSlats: toggle("Rear timber windbreak",true),
  pickups: toggle("Decorative overhead pickup stalks",true),
  cyrillic: toggle("Cyrillic marquee lettering",true),
  marquee: toggle("Marquee lettering panel",true),
  lamps: toggle("Warm practical bulbs",true),
  ...surface, timber, stone, ...lighting,
  metal: tint("Frame and floor joints",0x455056),
  trim: tint("Steel panels and fittings",0x8c9292),
  paint: tint("Roof valance and booth enamel",0x623a39),
  canvas: tint("Canvas roof",0x526876),
  canvasBand: tint("Alternate fabric stitched panels",0x627680),
  navy: tint("First coach finish",0x344e66),
  oxblood: tint("Second coach finish",0x8e5144),
  ivory: tint("Third coach and sign finish",0xc5b78d),
  pad: tint("Rubber and upholstery",0x35312d),
  glass: tint("Booth glazing and car lenses",0xcbdee2),
  light: tint("Warm practical colour",0xffd397),
};
export type ArenaPlan = Spec<typeof controls>;

/** Each new canvas/coach swatch has a distinct registered optical stock.
 * Keep wear material-generated, never bake shadow or highlights into it. */
function arenaPalette(p:ArenaPlan):Readonly<Record<string,GalleryFinish>> {
  const standard=finishes(p);
  // The stock table has no textile treatment; keep the canvas' optical
  // finish and actual panel geometry without publishing an orphan strength.
  const cloth={roughness:.88,weathering:p.wear} as const;
  const coloured={roughness:.62-.30*p.polish,weathering:p.wear,stock:"enamel",clearFinish:.28*p.polish} as const;
  return {
    ...standard,
    [symbol("finish.canvas")]:{...cloth,rgb:p.canvas},
    [symbol("finish.canvasBand")]:{...cloth,rgb:p.canvasBand},
    [symbol("finish.navy")]:{...coloured,rgb:p.navy},
    [symbol("finish.oxblood")]:{...coloured,rgb:p.oxblood},
    [symbol("finish.ivory")]:{...coloured,rgb:p.ivory},
  };
}

class BumperArena {
  readonly controls=controls;

  /** One conservative asset envelope; all editions use the baked-free plan. */
  createFixture(p:ArenaPlan) {
    const s=layout(p);
    return new ArenaFixture({min:[-s.halfX,0,-s.lip],max:[s.halfX,s.top,s.lip]});
  }

  /** Geometry is authored once, for either the signed provider or Models. */
  compose(f:Fixture,p:ArenaPlan) {
    if(!(f instanceof ArenaFixture))throw Error("Missing arena profile workshop");
    composeArena(f,p);
  }

  /** The same preview materials are sent to the ordinary park composer. */
  palette(p:ArenaPlan){return arenaPalette(p);}

  /** The front bulbs are light emitters only when those exact plates exist. */
  preview(p:ArenaPlan,stock:AssetConstruction,level:number) {
    return inlays(p,stock,level,"Marquee bulbs",1.15,([x,y,z])=>[x,y-.08,z-.035]);
  }
}

export default register(new BumperArena(),{
  id:"bumper-cars",
  name:"Covered bumper-car arena",
  category:"Amusement rides",
  description:"A low rounded dodgem circuit with an open arched canopy, ticket control, a ground-level boarding course and parked bumper cars.",
  kg:10500,
  examples:[
    ["Riverside park","Rounded steel circuit with a slate canvas roof, a timber windbreak and a Cyrillic marquee.",{}],
    ["Open boardwalk","Broader American pavilion, with the back open to the lawn and the pickup stalks omitted.",
      {width:17.7,depth:12.55,entryWidth:3.03,corner:2.3,bays:10,cars:10,headroom:4.52,rise:1.22,
       cyrillic:false,backSlats:false,pickups:false,canvas:0x4d695d,canvasBand:0x66766d,navy:0x524d65,ivory:0xc0b69e}],
    ["Neighbourhood fair","Smaller guarded steel deck and lower canvas roof, with a simple warm valance.",
      {width:14.15,depth:10.7,entryWidth:2.68,corner:1.4,bays:6,cars:5,headroom:3.88,rise:.79,
       lamps:false,canvas:0x6a635c,canvasBand:0x786e65,paint:0x544236,metal:0x44484a}],
  ],
});
