import input from "./residential-three.source.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";

/** Individually owned public exterior; source geometry is in the common centimetre ENU frame. */
export const residentialThree=observedFrontage(input as unknown as VerifiedSource,{
 heading:"Дом №3 · юго-восток",category:"Дома",
 description:"Терракотовые панели и светлые лоджии видны со двора. Невидимые фасады и число окон пока схематичны.",
 witnesses:["1408449913_649042488_23_1691909451", "1408452078_649042073_23_1691909459"], mainInk:"rust",base:"seamConcrete",roof:"roof",
 draw(w,mode){
  if(mode==="archive")return;

  // The repeated red panel and pale loggia bands are visible from two street stations. Keep all 98 jogs of the house; never flatten it to the envelope.
  const floorCount=5,step=w.top/floorCount;
  if(w.length<1.6) return;
  const doors:Readonly<Record<number,number>>={95:1.298,90:6.376,86:1.581,81:6.699,71:6.378,63:6.668};
  const entrance=doors[w.edge];
  if(entrance!==undefined)w.wall("mappedEntrance","publicMappedDoor","door",entrance-.55,entrance+.55,.03,2.14,.085);
  const bays=Math.max(1,Math.floor(w.length/3.05));
  const inwardNorth=[59,61,63,65,67,69,71,73,77,79,81,83,85].includes(w.edge);
  for(let f=0;f<floorCount;f++) {
   if(w.lod!=="far")w.wall("panelJ"+f,"panelJoint","seamConcrete",0,w.length,f*step+.08,f*step+.102,.018);
   for(let b=0;b<bays;b++){
    const u=(b+.5)*w.length/bays,bay=w.length/bays;
    if(f===0&&entrance!==undefined&&Math.abs(u-entrance)<1.50)continue;
    const balcony=inwardNorth&&w.length>7&&b%4===0&&f>0;
    const wide=Math.min(balcony?3.2:1.55,bay*(balcony?.94:.62));
    if(balcony){
     w.wall("loggiaFront"+f+"_"+b,"balconySpandrel","chalk",u-wide/2-.06,u+wide/2+.06,step*f-.02,step*f+.94,.12);
    }
    windows(w,"glazing"+f+"_"+b,u-wide/2,u+wide/2,f*step+(balcony?.97:.82),f*step+(balcony?2.54:2.16),balcony?3:2,balcony?"smokeGlass":"skyGlass","frame");
    if(w.lod==="near"&&bay>2.65)w.wall("panelSeam"+f+"_"+b,"panelJoint","seamConcrete",u-bay*.44,u-bay*.44+.024,f*step+.12,(f+1)*step,.02);
   }
  }
 }
});
