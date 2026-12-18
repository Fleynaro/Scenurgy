import input from "./inner-yard-small-volume.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

/** Individually owned public exterior; source geometry is in the common centimetre ENU frame. */
export const innerYardSmallVolume=observedFrontage(input as unknown as VerifiedSource,{
 heading:"Малое дворовое строение",category:"Дома",
 description:"Фасад не подтверждён: в двух направлениях перед ним зелень и припаркованные машины. Сохранены только контур и высота.",
 witnesses:[], mainInk:"baseGray",base:"stone",roof:"fadedZincRoof",
 draw(){
  // The nearby green kiosk cannot be identified confidently with this footprint. No doors, signs or invented facade detail.
 }
});
