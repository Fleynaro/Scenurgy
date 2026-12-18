import source from "./flower-one-a.source.json";
import {observedFrontage,sign,windows,type VerifiedSource} from "../../../construction/observed-frontage";
/** The small corner pavilion has a rounded cyan roof and tall ivory vertical shutters.
 * The curved section is clipped to its own archive shell, not a repeated house preset. */
export const flowerOneA=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово • цветочный павильон 1А",category:"Магазины",
 description:"Низкий павильон у Культуры: округлая голубая крыша, тёмная облицовка, светлые ламели и публичная витрина.",
 witnesses:["1408442277_649011870_23_1759224104","1408444037_649010927_23_1759224098","1408445624_649011477_23_1759222393"],
 mainInk:"shopCharcoal",base:"stone",roof:"roofCyan",gableInk:"shopCharcoal",
 draw(w){
  const l=w.length;
  if(w.edge===2){
   w.solid("cyanEave","shortAwning","roofCyan",l*.5,2.63,l-.07,.105,.43);
   windows(w,"flowerDisplay",l*.32,l*.70,.40,2.08,4,"smokeGlass","shopCharcoal");
   windows(w,"publicLeaf",l*.25,l*.34,.18,2.08,1,"glass3","shopCharcoal");
   for(const [i,x] of [.13,.81,.90].entries()){
    w.wall("sidePanel"+i,"lightCladding","creamSlat",l*x-.46,l*x+.46,.24,2.59,.045);
    if(w.lod==="near")for(let j=0;j<8;j++){
      const u=l*x-.40+j*.113;
      w.wall("batten"+i+"."+j,"slat","shutterBuff",u,u+.037,.25,2.60,.065);
    }
   }
   sign(w,"flowerCaption","ЦВЕТЫ",l*.46,2.29,l*.48,.27,"white");
  }else if(w.edge===1||w.edge===3){
   w.wall("oneReturnPanel","lightCladding","creamSlat",l*.61,l*.84,.31,2.48,.035);
  }
 }
});
