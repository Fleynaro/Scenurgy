import source from "./north-fifteen-a-hip.json";
import {ordinaryExterior} from "../../../construction/ordinary-exterior";
import {field,bank} from "../../../construction/registered-openings";
const obs=["1408392038_648981026_23_1759223503","1408388829_648986236_23_1759223512"] as const;
export const northFifteenAHip=ordinaryExterior(source,"светлый корпус 15А под зелёной вальмой",{
 description:"15А: два разнесённых вида подтверждают высокую зелёную вальму и светлый наружный объём с белыми группами окон на видимых сторонах. Это отдельный контур, не соседний тёмный сруб. Исходные 3м и план сохранены в сравнительном режиме; фотопрофиль около 7,1м.",
 unobserved:{family:"plain",wall:"baseGray",detail:"panelConcrete",bayM:5.9},fronts:{},
 sightings:obs,limitedFrontage:true,facadeEvidence:"two aligned street faces and steep green roof; hidden returns intentionally plain",
 floors:()=>2,streetPlinth:"panelConcrete",photographedRoof:{[source.group]:{sourceHeightM:3,eaveM:4.91,ridgeM:7.15,
  approximateRangeM:[6.62,7.82],across:[Math.cos(-.81),Math.sin(-.81)],material:"weatheredGreenRoof",
  dutchHip:{runM:3.22,upperBreakM:1.16,at:"northward"},stationIds:obs}},
 buildObservedWall:w=>{
  if((w.outward[0]>.51||w.outward[1]<-.50)&&w.length>4.7){
    field(w,"paleStreetWall","baseGray",0,w.length,w.plinth,w.h);
    field(w,"brightSimpleCornice","sill",0,w.length,w.h-.14,w.h-.02,.03);
    let n=0;
    if(w.h>4)for(const [i,x] of [.27,.69].entries())
      n+=bank(w,{id:"twoUpperSlenderPanes."+i,centre:w.length*x,width:1.02,centreY:3.84,height:1.28,panes:2});
    for(const [i,x] of [.26,.65].entries())
      n+=bank(w,{id:"lightLowerPanes."+i,centre:w.length*x,width:1.39,centreY:1.69,height:1.35,panes:2});
    return n;
  }
  return 0;
 },
});
