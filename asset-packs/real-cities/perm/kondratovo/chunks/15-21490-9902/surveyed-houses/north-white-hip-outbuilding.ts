import source from "./north-white-hip-outbuilding.json";
import {ordinaryExterior} from "../../../construction/ordinary-exterior";
import {field} from "../../../construction/registered-openings";
const obs=["1408423063_648975737_23_1691908637","1408426547_648975220_23_1691908628","1408424226_648975546_23_1691908634"] as const;
export const northWhiteHipOutbuilding=ordinaryExterior(source,"белый объём с зелёной вальмой",{
 description:"Небольшой белый наружный объём с зелёной четырёхскатной крышей. Несколько уличных кадров подтверждают её профиль, но нижняя часть экранирована. Внутреннее назначение, закрытые стены, двери и перегородки не моделируются.",
 unobserved:{family:"plain",wall:"chalk",detail:"stone",bayM:6.8},fronts:{},sightings:obs,streetPlinth:"baseGray",floors:()=>1,
 limitedFrontage:true,facadeEvidence:"separated public roof views; only upper visible walls; no site details",
 photographedRoof:{[source.group]:{sourceHeightM:6,eaveM:3.42,ridgeM:5.02,approximateRangeM:[4.4,5.7],
   across:[0,1],material:"weatheredGreenRoof",dutchHip:{runM:2.82,at:"northward"},stationIds:obs}},
 buildObservedWall:w=>{
   field(w,"thinBrownEdge","deepBrick",0,w.length,w.h-.16,w.h-.018,.025);
   return 0; // Do not infer any access from a low building mass.
 },
});
