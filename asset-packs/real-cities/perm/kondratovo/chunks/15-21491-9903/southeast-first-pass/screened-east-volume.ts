import input from "./screened-east-volume.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

/** Individually owned public exterior; source geometry is in the common centimetre ENU frame. */
export const screenedEastVolume=observedFrontage(input as unknown as VerifiedSource,{
 heading:"Небольшое строение на востоке",category:"Дома",
 description:"Ни один из двух уличных видов не раскрывает фасад за ограждением; только исходный объём, без придуманного назначения и входов.",
 witnesses:[], mainInk:"seamConcrete",base:"stone",roof:"roof",
 draw(){
  // This public street does not expose the surface of the structure. Use the native envelope, not the roofs of the neighbouring houses.
 }
});
