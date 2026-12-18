import source from "./south-one.source.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";
const main="1580487604";
/** Two public directions verify the rusty timber gables beneath folded silver roofs.
 * Lower shutters behind vegetation are approximations, not surveyed entrances. */
export const southOne=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово • дом 1, южная улица",category:"Дома",
 description:"Южный частный дом с парными видимыми щипцами, серебристой кровлей и светлой нижней кладкой. Невидимые за листвой окна отмечены как интерпретация; точки входов не выдуманы.",
 witnesses:["1408415636_649032395_23_1759225496","1408418649_649032709_23_1759225491","1408412517_649032114_23_1759225500"],
 mainInk:"pale",base:"panelConcrete",roof:"zinc",
 draw(w){
  if(w.part!==main||w.length<3.5)return;
  const l=w.length,n=w.outward[1]>.66;
  if(n){
   for(const [i,t] of [.27,.75].entries()){
    const x=l*t;windows(w,"gableLight"+i,x-.55,x+.55,3.90,4.76,2,"glass2","frame");
    if(w.lod==="near")for(let u=0;u<4;u++)w.wall("woodHorizontal"+i+"."+u,"timberGableCourse","balconyBrick",x-.62,x+.62,3.60+u*.28,3.66+u*.28,.030);
   }
  }
  if(w.lod!=="far")for(const [i,t] of [.24,.53,.80].entries()){
   const x=l*t;windows(w,"lowerAprx"+i,x-.40,x+.40,1.38,2.54,2,"glass2","frame");
   w.wall("stoneLintel"+i,"lintel","sill",x-.49,x+.49,2.55,2.63,.034);
  }
 }
});
