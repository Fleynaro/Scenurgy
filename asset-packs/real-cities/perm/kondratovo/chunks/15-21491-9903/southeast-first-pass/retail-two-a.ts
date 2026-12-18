import input from "./retail-two-a.source.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";

/** Individually owned public exterior; source geometry is in the common centimetre ENU frame. */
export const retailTwoA=observedFrontage(input as unknown as VerifiedSource,{
 heading:"Торговый корпус №2А · юго-восток",category:"Магазины",
 description:"Два исходных объёма, длинный торговый фасад с чередой витрин; цветовые полосы приблизительны; соседние вывески и временные киоски не копировались.",
 witnesses:["1408456928_649029981_23_1759222369", "1408455753_649027152_23_1759222372"], mainInk:"baseGray",base:"seamConcrete",roof:"roof",
 draw(w,mode){
  if(mode==="archive")return;

  w.solid("capping","roofFascia","zinc",w.length/2,w.top-.095,w.length-.018,.13,.072);
  if(w.part!=="2626850994"||w.edge!==0)return;
  const bays=Math.max(1,Math.round(w.length/5.6)),span=w.length/bays;
  for(let i=0;i<bays;i++){
   const a=i*span;
   w.wall("fascia"+i,"shopFrontFascia",i%3===0?"shopCharcoal":i%3===1?"rust":"baseGray",a+.025,a+span-.025,2.72,3.54,.063);
   windows(w,"shopfront"+i,a+.32,a+span-.32,.45,2.53,3,i%4===0?"smokeGlass":"glass2","zinc");
   if(w.lod!=="far")w.wall("rainPost"+i,"shopfrontPost","zinc",a+.13,a+.21,.16,2.68,.072);
  }
 }
});
