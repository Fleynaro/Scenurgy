import source from "./culture-two-b-one.source.json";
import {observedFrontage,sign,windows,type VerifiedSource} from "../../../construction/observed-frontage";

/** Compact corner coffee/food unit. The western and southern public faces
 * are evidenced independently of the adjoining no. 2Б/2 footprint. */
export const cultureTwoBOne=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово • кафе 2Б/1 на Культуры",category:"Магазины",
 description:"Отдельный коричневый киоск 2Б/1. Высокое угловое остекление, светлая узкая отделка и зелёный акцент, видимые с улицы в 2025.",
 witnesses:["1408436055_649011433_23_1759224116","1408439157_649011657_23_1759224109","1408437726_649008962_23_1691909833"],
 mainInk:"shopWalnut",base:"stone",roof:"roof",
 draw(w,mode){
  if(mode==="archive")return;
  const l=w.length;
  w.solid("darkFascia","cornice","shopWalnut",l*.5,2.81,l-.02,.32,.15);
  if(w.edge===0||w.edge===3){
   const f=w.edge===0;
   windows(w,f?"westDisplay":"southPublicFront",l*(f?.18:.11),l*(f?.87:.91),.22,2.46,f?3:2,"smokeGlass","shopCharcoal");
   const u=l*(f?.14:.86);
   w.wall("creamVerticalStrip","facadePilaster","creamSlat",u-.12,u+.12,.16,2.65,.083);
   w.wall("displayTransom","shopWindowCrossbar","shopCharcoal",l*.18,l*.86,1.92,1.98,.078);
   if(f){
    w.wall("coffeePaint","publicSignBacking","faceGreen",l*.06,l*.23,.82,1.96,.10);
    if(w.lod!=="far")for(const [i,c] of [..."КОФЕ"].entries())
     sign(w,"coffeePaintLetter"+i,c,l*.144,1.70-i*.214,.19,.18,"white",.128);
    sign(w,"coffeeCaption","КОФЕ",l*.47,2.73,l*.56,.20,"white",.173);
   }
  }
  if(w.lod==="near"&&w.edge===1)for(let i=0;i<9;i++){
   const u=l*(i+.6)/10;w.wall("standingSeam"+i,"brownSidingSeam","weatheredGreenRoof",u,u+.021,.45,2.55,.018);
  }
 }
});
