import source from "./g4625803333.json";
import {archiveOwner} from "./source-shell";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

const fallback=archiveOwner(source);
export const eastPassageBlueCabin=observedFrontage({...source,sourceTile:"15/21491/9901",ownerTile:"15/21491/9901",
 refs:["15/21491/9901"],label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — синий корпус у восточного проезда",
 category:"Дома",
 description:"Синий профилированный металл и светлые наружные панели на существующем исходном контуре.",
 witnesses:["1408488908_648914382_23_1788419230","1408487858_648913860_23_1758790362"],
 mainInk:"darkBlue",base:"seamConcrete",roof:"fadedZincRoof",partNamespace:"archiveSouthwestMid",
 draw(w,m){
  if(m==="archive")return;
  const L=w.length;
  w.wall("thinSilverRim","metalRoofFascia","zinc",0,L,2.88,2.99,.031);
  if(w.edge===0){
   for(const [i,t] of [.26,.63].entries()){
    const x=t*L;
    w.wall("lightOuterLeaf"+i,"visibleSheetMetalLeaf","baseGray",x-.57,x+.57,.31,2.52,.053);
    if(w.lod!=="far")w.wall("leafLatch"+i,"visibleSheetMetalLatch","door",x+.37,x+.42,1.36,1.54,.071);
   }
  }
  if(w.lod==="far")return;
  for(let i=1,n=Math.max(2,Math.floor(L/(w.lod==="near"?.195:.43)));i<n;i++){
   const x=L*i/n;
   if(w.edge===0&&[.26,.63].some(t=>Math.abs(t*L-x)<.59))continue;
   w.wall("rib"+i,"profiledCladdingRib","darkBlue",x-.016,x+.015,.48,2.88,.027);
  }
 },
});

/** Change the existing owned drawing; no second city copy of this group. */
export const owner={
 ...fallback,place:(s:Parameters<typeof fallback.place>[0],mode:"archive"|"panorama"="archive")=>
 mode==="panorama"?eastPassageBlueCabin.place(s):fallback.place(s),
};
