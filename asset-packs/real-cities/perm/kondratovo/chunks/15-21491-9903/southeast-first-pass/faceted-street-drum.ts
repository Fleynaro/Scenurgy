import input from "./faceted-street-drum.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

/** Individually owned public exterior; source geometry is in the common centimetre ENU frame. */
export const facetedStreetDrum=observedFrontage(input as unknown as VerifiedSource,{
 heading:"Гранёный уличный объём у торгового ряда",category:"Магазины",
 description:"Отдельная маленькая гранёная оболочка у торгового ряда; сверху светлый пояс. Прямоугольный синий павильон рядом не относится к этой геометрии.",
 witnesses:["1408442277_649011870_23_1759224104", "1408444037_649010927_23_1759224098"], mainInk:"baseGray",base:"zinc",roof:"fadedZincRoof",
 draw(w,mode){
  if(mode==="archive")return;

  w.wall("paleCrown","screenedUpperBand","chalk",0,w.length,w.top*.69,w.top-.17,.04);
  w.wall("capStrip","darkUpperSeam","fadedZincRoof",0,w.length,w.top-.16,w.top-.065,.046);
 }
});
