import source from "./magnit-one-g.source.json";
import {observedFrontage,sign,windows} from "../../../construction/observed-frontage";
import type {VerifiedSource} from "../../../construction/observed-frontage";

/** Eastern brick grocery: photographed in 2025 after the empty 2023 frontage.
 * Its seven-sided plan and road frontage stay fixed to the source. */
export const magnitOneG=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово • магазин 1Г",category:"Магазины",
 description:"Кирпичный двухъярусный магазин. Отдельная скошенная угловая витрина, стройная верхняя лента окон и кирпичный фасад без коллажа с фотографии.",
 witnesses:["1408447485_649020842_23_1759224373","1408444317_649020606_23_1759224366","1408450348_649021133_23_1759224380","1408451410_649018708_23_1759222383","1408449591_649016249_23_1759222386"],
 mainInk:"darkBrick",base:"stone",roof:"roof",
 draw(w){
  const l=w.length,i=w.edge;
  w.wall("parapet","metalRoofEdge","deepBrick",0,l,5.84,6,.033);
  if(i===3){
   windows(w,"cornerUpper",l*.19,l*.81,3.32,5.17,3,"glass2","black");
   windows(w,"cornerPublicEntry",l*.26,l*.74,.14,2.42,3,"glass2","black");
   w.solid("cap","entryCanopy","deepBrick",l*.5,2.52,l*.78,.125,.48);
   sign(w,"words","МАГНИТ",l*.5,5.34,l*.65,.35,"white");
  } else if(i===4||i===5){
   const bays=i===5?[.07,.20,.33,.46,.58,.69,.80,.92]:[.11,.25,.39,.56,.72,.89];
   for(const [n,p] of bays.entries()){
    const u=l*p,bw=l/bays.length*(n%4===0?.65:n%3===0?.42:.52);
    windows(w,"upper"+n,u-bw*.5,u+bw*.5,3.36+(n%3===0?0:.09),5.03,n%4===0?2:1,n%3===1?"glass":"glass2","deepBrick");
   }
   if(i===4){
    windows(w,"shopDoor",l*.33,l*.56,.11,2.48,4,"smokeGlass","deepBrick");
    w.wall("recessBrick","brickRecess","deepBrick",l*.17,l*.33,.17,2.54,.048);
    windows(w,"displayWide",l*.59,l*.93,.31,2.34,5,"glass","deepBrick");
    if(w.lod!=="far"){
     w.wall("entryTransom","entryTransom","umber",l*.33,l*.56,1.99,2.06,.085);
     w.wall("storeTransom","windowMullion","umber",l*.59,l*.93,1.85,1.92,.085);
    }
   }else{
    for(const [k,t] of [.19,.48,.77].entries())windows(w,"showcase"+k,l*t-1.59,l*t+1.59,.34,2.28,k===1?4:2,k===1?"glass":"glass2","deepBrick");
   }
   sign(w,"mark","МАГНИТ",l*.60,5.34,l*.36,.33,"white");
   w.wall("header","brickCourse","deepBrick",.32,l-.32,2.77,2.98,.068);
  } else if(i===1||i===2){
   // These unshowy return elevations are distinct from the public display fronts.
   for(const [k,t] of [.20,.73].entries())windows(w,"short"+k,l*t-.39,l*t+.39,3.76,4.83,1,"glass2","black");
   if(i===1)windows(w,"singleDisplay",l*.42,l*.54,.46,2.22,2,"glass2","black");
  }
 }
});
