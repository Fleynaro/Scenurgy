import source from "./g4714358043.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
export const owner=observedFrontage(ref,{
 heading:"Подлесная: малый светлый объём с синими панелями",category:"Дома",
 description:"Архивная оболочка без изменения высоты. Синие фасадные вставки на видимой стороне; инженерные детали и надписи не воспроизводятся.",
 witnesses:["1408611944_648831265_23_1727949063","1408611314_648829350_23_1759400341"],
 mainInk:"blankDrum",base:"seamConcrete",roof:"fadedZincRoof",gableInk:"blankDrum",
 partNamespace:"archivePodlesnayaBlueVolume",
 draw(w,mode){
  if(mode==="archive"||w.length<4||w.outward[0]>.2)return;
  const l=w.length;
  for(const [j,t] of [.18,.49,.79].entries()){
   const x=t*l;
   w.wall("blueCladding"+j,"bluePaintedPanel","blue",x-.66,x+.66,.13,2.52,.045);
   w.wall("blueCladdingSeam"+j,"panelJoint","darkBlue",x-.009,x+.009,.13,2.52,.054);
  }
 },
});
