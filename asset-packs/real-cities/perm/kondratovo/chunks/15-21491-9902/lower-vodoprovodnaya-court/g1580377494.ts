import source from "./g1580377494.json";
import geo from "./court.generated.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import {bronzeBrickLoggia,darkBrickBay,mappedCourtEntry} from "./court-facade-materials";

export const lowerCourtEastOwner=observedFrontage({...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — восточный дом с остеклёнными лоджиями",category:"Дома",
 description:"На двух видимых сторонах светлые лоджии, тёмный кирпич восточных углублений и отмеченные входы с запада.",
 witnesses:["1408443339_648967843_23_1691907815","1408443142_648967349_23_1691907814","1408443542_648968359_23_1691907817","1408440923_648968674_23_1691907840"],
 mainInk:"goldBrick",base:"panelConcrete",roof:"roof",partNamespace:"archiveLowerVodoprovodnayaEast",
 draw(w,mode){
  if(mode==="archive")return;
  if([21,25,29].includes(w.edge))bronzeBrickLoggia(w,"longEasternLoggia",2.889,.057,3.07);
  else if([3,7,11,15].includes(w.edge))bronzeBrickLoggia(w,"shortWesternLoggia",2.891,.08,3.08);
  else if([19,23,27,31].includes(w.edge))darkBrickBay(w,w.edge===27);
  else if([5,9,13].includes(w.edge)){
   // The west camera shows matching yellow masonry through the recessed
   // central walls, so do not paint them to match the opposite facade.
   w.wall("lightWesternRecess","yellowBrickRecess","warmBrick",.011,w.length-.01,.60,26.83,.018);
   for(let f=0;f<8;f++){
    const y=3.08+f*2.885;
    w.wall("recessVerticalEdge"+f,"lightFloorSeam","chalk",.012,w.length-.011,y+.16,y+.255,.033);
   }
  }
  mappedCourtEntry(w,geo.anchors["2052176"],"2052176",false);
  mappedCourtEntry(w,geo.anchors["2052177"],"2052177",false);
 },
});
