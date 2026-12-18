import source from "./small-rust-volume.json";
import {ordinaryExterior} from "../../../construction/ordinary-exterior";
import {field} from "../../../construction/registered-openings";
const obs=["1408390404_648983653_23_1759223508"] as const;
export const smallRustVolume=ordinaryExterior(source,"низкий красно-бурый объём",{
 description:"В ближнем ракурсе над передним ограждением видна полоса красно-бурой наружной обшивки и скромная кровля. Другие грани закрыты; исходная отметка и план не меняются. Никаких выведенных из кадра дверей, ограды или двора.",
 unobserved:{family:"plain",wall:"pavement",detail:"deepBrick",bayM:5.7},fronts:{},sightings:obs,
 limitedFrontage:true,facadeEvidence:"one mapped visible top band; walls screened, map height and roof plan unchanged",
 floors:()=>1,flatRoofPigments:{[source.group]:"deepBrick"},streetPlinth:"seamConcrete",
 buildObservedWall:w=>{
  if(w.outward[1]<-.35||w.outward[0]>.69){
   field(w,"rustMutedTopCladding","russet",0,w.length,Math.max(w.plinth,w.h-.67),w.h-.025,.021);
   field(w,"quietRainEdge","deepBrick",0,w.length,w.h-.098,w.h-.021,.029);
  }
  return 0;
 },
});
