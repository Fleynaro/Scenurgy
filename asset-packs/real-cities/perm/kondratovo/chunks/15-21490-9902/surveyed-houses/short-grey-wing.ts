import source from "./short-grey-wing.json";
import {ordinaryExterior} from "../../../construction/ordinary-exterior";
import {field} from "../../../construction/registered-openings";
const obs=["1408392038_648981026_23_1759223503","1408390404_648983653_23_1759223508"] as const;
export const shortGreyWing=ordinaryExterior(source,"малый серый скат",{
 description:"На двух уличных видах над растительностью попадает одна и та же светлая кровля малого прямоугольного объёма; соседние красные крыши относятся к другим контурам. Нижние стены закрыты. Сохранили архивный габарит и примерный серый двускатный профиль по фото.",
 unobserved:{family:"plain",wall:"seamConcrete",detail:"baseGray",bayM:5.1},fronts:{},sightings:obs,
 limitedFrontage:true,facadeEvidence:"two correlated small grey roof views; no claimed frontage, entrance, or use",
 floors:()=>1,photographedRoof:{[source.group]:{sourceHeightM:3,eaveM:2.66,ridgeM:3.77,approximateRangeM:[3.30,4.24],
  across:[Math.cos(.53),Math.sin(.53)],material:"fadedZincRoof",atticLights:false,stationIds:obs}},
 buildObservedWall:w=>{
  if(w.outward[0]>.47)field(w,"greyQuietRim","baseGray",0,w.length,w.h-.18,w.h-.041,.029);
  return 0;
 },
});
