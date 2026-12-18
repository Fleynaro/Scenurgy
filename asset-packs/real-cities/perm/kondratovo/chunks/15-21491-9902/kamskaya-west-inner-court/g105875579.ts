import source from "./g105875579.source.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";

export const kamskayaPaleBrickCourt=observedFrontage({...source,ownerTile:source.sourceTile,refs:["15/21490/9902","15/21491/9902"],label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — длинный двухэтажный корпус напротив двора",
 category:"Дома",
 description:"Бледный кирпич, выраженные красные простенки верхнего ряда и видимые двери со стороны двора.",
 witnesses:["1408434332_648954131_23_1691908311","1408433705_648954378_23_1691908309","1408434815_648953940_23_1691908312",
  "1408436288_648953357_23_1691908316","1408436747_648953188_23_1691908317","1408435721_648953570_23_1691908314"],
 mainInk:"pale",base:"seamConcrete",roof:"weatheredAnthraciteRoof",
 partNamespace:"archiveKamskayaCourtPaleBrick",
 draw(w,m){
  const west=w.part.endsWith("west"),L=w.length;
  if(m==="archive"||w.edge!==(west?3:2))return;
  const door=west?[{t:.202,wide:false}]:[{t:.238,wide:false},{t:.64,wide:true}];
  w.solid("entireEave","projectingRoofEdge","umber",L*.5,5.91,L-.06,.13,.33);
  w.wall("upperFrieze","visibleBrickFrieze","warmBand",0,L,5.608,5.82,.029);
  w.wall("horizontalBrickChange","masonryBelt","warmBand",.01,L-.01,3.33,3.44,.029);
  const n=west?4:9;
  for(let i=0;i<n;i++){
   const u=L*(i+.5)/n,wid=1.36+(i%3===2?.18:0);
   w.wall("salmonPier"+i,"upperMasonryPier","rust",u-L/(2*n)+.05,u-wid*.55,3.55,5.62,.052);
   windows(w,"upperRow"+i,u-wid*.49,u+wid*.49,3.48,5.35,2,i%3===1?"smokeGlass":"glass3",i%3===1?"shutterJoint":"frame");
   if(w.lod==="near")w.wall("upperSill"+i,"castSill","sill",u-wid*.52,u+wid*.52,3.455,3.51,.086);
   if(i%3!==0&&!door.some(d=>Math.abs(d.t*L-u)<1.50)){
    windows(w,"lowerProtected"+i,u-.46,u+.46,.76,2.10,1,"smokeGlass","shutterJoint");
    if(w.lod!=="far")for(let j=-1;j<=1;j++){
     const x=u+.22*j;
     w.wall("lowerGuard"+i+"."+String(j+1),"windowProtectiveBar","shutterJoint",x-.017,x+.017,.787,2.07,.088);
    }
   }
  }
  for(const [i,d] of door.entries()){
   const u=L*d.t,half=d.wide?1.12:.45,top=d.wide?2.54:2.18;
   w.wall("courtDoor"+i+".reveal","visibleDoorRecess","door",u-half-.047,u+half+.047,.10,top+.035,.043);
   w.wall("courtDoor"+i+".leaf","visibleCourtDoor",d.wide?"baseGray":"warmBand",u-half,u+half,.16,top,.061);
   if(d.wide)w.wall("courtDoor"+i+".upperLight","visibleDoorGlazing","smokeGlass",u-half+.12,u+half-.12,1.86,2.46,.079);
   w.solid("courtDoor"+i+".hood","entryCanopy",d.wide?"seamConcrete":west?"weatheredGreenRoof":"warmBand",u,top+.09,2*half+.26,.12,d.wide?.73:.41);
  }
 },
});
