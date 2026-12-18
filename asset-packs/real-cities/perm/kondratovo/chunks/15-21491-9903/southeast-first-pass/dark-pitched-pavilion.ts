import input from "./dark-pitched-pavilion.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

/** Individually owned public exterior; source geometry is in the common centimetre ENU frame. */
export const darkPitchedPavilion=observedFrontage(input as unknown as VerifiedSource,{
 heading:"Строение с тёмной скатной кровлей",category:"Дома",
 description:"Отдельный тёмный объём с крутой двускатной крышей отмечен с двух уличных направлений. Уклон приближён, функция не назначена.",
 witnesses:["1408450235_649012971_23_1759224409", "1408456176_649011107_23_1759224422"], mainInk:"darkBrick",base:"stone",roof:"brownSlateRoof",
 draw(w,mode){
  if(mode==="archive")return;

  if(w.lod!=="far")w.wall("upperApron","wallCoping","shopWalnut",.04,w.length-.04,1.56,1.69,.035);
 }
});
