import source from "./grocery-three-one.source.json";
import {observedFrontage,sign,windows,type VerifiedSource} from "../../../construction/observed-frontage";

/** A separate August 2023 grocery, not a repeat of 1Г or the Kultura stalls.
 * Its nominal 3 m shell is unmodified; the two materials visible on the long
 * east return are laid perpendicular to one another. */
export const southGroceryThreeOne=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово • магазин 3/1 у Садового Кольца",category:"Магазины",
 description:"Небольшой магазин на юго-востоке: вертикальная серая и горизонтальная светлая обшивка, широкая северная витрина и красные буквы над входом. Снимки августа 2023.",
 witnesses:["1408441895_649039199_23_1691909416","1408441967_649038615_23_1691909415","1408442074_649037503_23_1691909412"],
 mainInk:"zinc",base:"stone",roof:"roof",
 draw(w,mode){
  if(mode==="archive")return;
  const l=w.length;
  w.solid("rainEdge","flatMetalRoofEdge","chalk",l*.5,2.89,l-.022,.16,.20);
  if(w.edge===0){
   w.wall("sunFadedPanel","opaqueFacadePanel","shutterBuff",l*.047,l*.64,.79,2.54,.045);
   w.wall("lowSheeting","horizontalCladding","chalk",l*.04,l*.67,.12,.80,.055);
   if(w.lod!=="far")for(let i=0;i<8;i++){const y=.16+i*.080;w.wall("sheetLap"+i,"horizontalSeam","zinc",.22,l*.66,y,y+.018,.065);}
   if(w.lod==="near")for(let i=0;i<18;i++){const x=l*.69+i*l*.016;w.wall("verticalFold"+i,"metalCorrugation","fadedZincRoof",x,x+.026,.18,2.52,.032);}
   w.wall("fadedLowerMetal","weatheredMetalCladding","warmBand",l*.72,l*.87,.13,.40,.040);
  }else if(w.edge===3){
   // The wide pair is the only observed public opening; neighboring
   // advertising and private access are not represented by facade cutouts.
   // This source edge runs west-to-east. Seen from the archive station
   // in front, world-east is to the left of the photo: blank closed panel
   // on the near corner, glazing beyond it (lower arc-coordinate u).
   windows(w,"publicShopFront",l*.073,l*.565,.16,2.35,4,"glass2","frame");
   w.wall("shopGlassTransom","paintedDisplayFrame","frame",l*.075,l*.561,1.88,1.934,.080);
   w.wall("publicGlazedDoubleLeaf","shopDoorMullion","frame",l*.295,l*.312,.17,1.88,.086);
   if(w.lod==="near")for(const [i,u] of [.254,.353].entries())
    w.wall("pairedPublicHandle"+i,"glazedDoorPull","chalk",l*u-.06,l*u+.06,1.04,1.074,.094);
   w.wall("paleClosedPanel","opaqueWindowPanel","chalk",l*.591,l*.883,.36,2.30,.058);
   w.wall("storeRedPanel","signBacking","chalk",l*.14,l*.90,2.47,2.80,.087);
   sign(w,"groceryLetters","МАГАЗИН",l*.48,2.51,l*.66,.25,"rust",.157);
  }
 }
});
