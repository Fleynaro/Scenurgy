import source from "./thirty-nine-one.source.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";
import {hipPlanes,piecewiseObservedRoof} from "../../../construction/analytic-observed-roof";
import type {XZ} from "../../../../../construction/observed-model";

const fixed=source as unknown as VerifiedSource,part=fixed.parts[0]!;
const outline=part.polys[0]!.rings[0]!.map(([e,n]):XZ=>[e/100,n/100]);
// The cropped gable peak is visible in both 2023 views. Allow 10–13.3 m
// for the roof from rays across the silhouette envelope (not a survey).
// The horizontal source length is never changed to fit a photograph.
const eave=6.10;
const pitched=piecewiseObservedRoof(part,eave,hipPlanes(outline,[.9964,-.0851],eave,11.65,2.0,.67));

/** The small distinct №39/1 home is not the silver hipped №20 facade.
 * Its west and courtyard sides remain plain interpretations, without
 * guesses about hidden ground-level doors, ownership or personal items. */
export const houseWestThirtyNineOne=observedFrontage({...fixed,pitched},{
 heading:"Кондратово • кирпичный дом №39/1",category:"Дома",
 description:"Небольшой рыжий дом с обрезанным фронтоном, бежевой кровлей и парой чердачных окон. Контур архивный, высота приблизительно восстановлена только в режиме панорам.",
 witnesses:["1408387463_648996364_23_1691910168","1408387254_648999710_23_1691910177","1408387129_649001653_23_1691910184"],
 mainInk:"rust",base:"deepBrick",roof:"tanShingle",gableInk:"rust",
 draw(w,mode){
  if(mode==="archive")return;
  const l=w.length;
  if(w.edge===2){
   // Paired sleeping-level daylight openings above the low gable shoulder
   // are visible from standing on the public street. No underground or
   // ground-floor access has been measured through the screened planting.
   for(const [i,t] of [.38,.56].entries()){
    const u=l*t;
    windows(w,"pairedAtticSash"+i,u-.40,u+.40,7.31,8.48,1,"glass3","frame");
   }
   w.wall("tileColoredLine","brickEaves","terra",.1,l-.1,5.98,6.12,.018);
  }else if(w.edge===1){
   // The visible east gable is a short closed projection over the eave,
   // not a second building: its mates start on the source outer wall.
   w.pediment("eastCrossGable","rust","tanShingle",l*.38,3.63,6.03,2.18,2.94);
   windows(w,"eastDormerSash",l*.38-.39,l*.38+.39,6.22,7.42,1,"glass3","frame");
   windows(w,"eastUpperRoom",l*.72-.49,l*.72+.49,3.66,5.04,2,"smokeGlass","frame");
   if(w.lod==="near")w.solid("eastUpperSill","castWindowSill","sill",l*.72,3.63,1.14,.09,.13);
  }
 }
});
