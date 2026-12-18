import source from "./g2029437336.source.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";

const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
export const owner=observedFrontage(ref,{
 heading:"Встречная: низкий светлый кирпичный объём",
 category:"Дома",
 description:"Точная оболочка 6 м. Светлая кладка, узкий верхний проём и выветренный цоколь видны с Встречной. Скрытые грани и разметка на стене не восстанавливались.",
 witnesses:["1408600547_648867002_23_1759400298","1408601442_648864070_23_1759400301"],
 mainInk:"pale",base:"seamConcrete",roof:"weatheredAnthraciteRoof",gableInk:"pale",
 partNamespace:"archiveVstrechnayaMulyanskaBrick",
 draw(w,mode){
  if(mode==="archive"||(w.edge!==2&&w.edge!==3))return;
  const L=w.length;
  w.wall("shallowCap","weatheredParapetBand","darkBrick",.008,L-.008,5.87,5.995,.025);
  w.wall("shadowBelowCap","masonryEave","baseGray",.01,L-.01,5.77,5.87,.014);
  if(w.edge!==2)return;
  const u=L*.58;
  w.wall("brickSill","paintedMasonryReveal","seamConcrete",u-.43,u+.43,3.54,4.78,.023);
  windows(w,"upperSlit",u-.34,u+.34,3.64,4.70,1,"glass2","seamConcrete");
  if(w.lod!=="far")w.wall("footing","agedBrickFooting","baseGray",.015,L-.015,.49,.82,.012);
 },
});
