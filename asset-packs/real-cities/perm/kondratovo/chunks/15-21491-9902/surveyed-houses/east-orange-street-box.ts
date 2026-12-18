import source from "./east-orange-street-box.json";
import {ordinaryExterior} from "../../../construction/ordinary-exterior";
import {bank,field} from "../../../construction/registered-openings";
const obs=["1408443542_648995665_23_1789969490"] as const;
export const eastOrangeStreetBox=ordinaryExterior(source,"павильон с оранжевым поясом",{
 description:"Восточный низкий павильон: на открытом фасаде над белым остеклением яркая оранжевая полоса. Лучи попадают в этот исходный контур, не в соседний технический объём. Остальные стороны и надпись не реконструированы, высота 3м сохранена.",
 unobserved:{family:"plain",wall:"baseGray",detail:"sill",bayM:5.2},fronts:{},sightings:obs,streetPlinth:"seamConcrete",floors:()=>1,
 limitedFrontage:true,facadeEvidence:"one unambiguous public-facing glazed side; rear and neighbouring facilities remain neutral",
 flatRoofPigments:{[source.group]:"shopCharcoal"},
 buildObservedWall:w=>{
  const L=w.length;
  if(w.outward[0]>.61&&L>3.2){
    field(w,"orangeUnletteredFrieze","storeOrange",0,L,2.33,2.94,.062);
    field(w,"lowerGlazingBand","shopCharcoal",L*.11,L*.94,Math.max(w.plinth,.58),2.33,.025);
    let n=0;
    for(const [i,x] of [.24,.50,.77].entries())
      n+=bank(w,{id:"whitePublicGlazing."+i,centre:L*x,width:L*.205,centreY:1.59,height:1.48,panes:i===1?2:1,depth:.043});
    return n;
  }
  return 0;
 },
});
