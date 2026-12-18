import source from "./flower-one-a.source.json";
import {photoShowcase} from "./photo-showcase";
import {observedFrontage,sign,windows,type VerifiedSource} from "../../../construction/observed-frontage";
/** The small corner pavilion has a rounded cyan roof and tall ivory vertical shutters.
 * The curved section is clipped to its own archive shell, not a repeated house preset. */
export const flowerOneA=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово • цветочный павильон 1А",category:"Магазины",
 description:"Низкий павильон у Культуры: округлая голубая крыша, тёмная облицовка, светлые ламели и публичная витрина.",
 witnesses:["1408442277_649011870_23_1759224104","1408444037_649010927_23_1759224098","1408445624_649011477_23_1759222393"],
 mainInk:"shopCharcoal",base:"stone",roof:"roofCyan",gableInk:"shopCharcoal",
 draw(w,mode){
  const l=w.length;
  if(w.edge===2){
   w.solid("cyanEave","shortAwning","roofCyan",l*.5,2.63,l-.07,.105,.43);
   const photo=mode==="panorama";
   if(photo){
    // September 2025 straight and oblique shots agree on three light lower
    // panels divided by solid dark cladding, not one five-pane window.
    for(const [i,[a,b]] of ([[.404,.503],[.550,.646],[.675,.769]] as const).entries()){
     photoShowcase(w,{id:"flowerBay"+i,left:a*l,right:b*l,bottom:.27,top:1.96,panes:1,
      frame:"shopCharcoal",lights:["smokeGlass","glass2"],lower:{height:.83,paints:[i===2?"blankDrum":"shutterBuff"]}});
    }
    photoShowcase(w,{id:"flowerSideLight",left:.305*l,right:.371*l,bottom:.31,top:1.88,
      panes:1,frame:"shopCharcoal",lights:["glass2"]});
   }else{
    windows(w,"flowerDisplay",l*.32,l*.70,.40,2.08,4,"smokeGlass","shopCharcoal");
    windows(w,"publicLeaf",l*.25,l*.34,.18,2.08,1,"glass3","shopCharcoal");
   }
   const shutters:readonly (readonly [number,number])[]=photo?[[.135,.064],[.260,.097],[.951,.072]]:[[.13,.92/l],[.81,.92/l],[.90,.92/l]];
   for(const [i,[x,width]] of shutters.entries()){
    const a=l*(x-width/2),b=l*(x+width/2);
    w.wall("sidePanel"+i,"lightCladding","creamSlat",a,b,.24,2.59,.045);
    if(w.lod==="near")for(let j=0;j<8;j++){
      const u=photo?a+(b-a)*(.07+j*.122):l*x-.40+j*.113;
      w.wall("batten"+i+"."+j,"slat","shutterBuff",u,u+.037,.25,2.60,.065);
    }
   }
   sign(w,"flowerCaption","ЦВЕТЫ",(photo?.66:.46)*l,2.29,l*.48,.27,"white");
  }else if(w.edge===1||w.edge===3){
   w.wall("oneReturnPanel","lightCladding","creamSlat",l*.61,l*.84,.31,2.48,.035);
  }
 }
});
