import source from "./g5733078437.json";
import {observedFrontage,windows,type FrontWall,type VerifiedSource} from "../../../construction/observed-frontage";

const owners=["1408474582_648894112_23_1788419771","1408473051_648892188_23_1788419804"] as const;
const floors=15,pitch=2.91,first=3.36;
/** This is the neighboring tower visible beyond the landscaped islands,
 * not the white-banded 5197384206. Its west face puts broad orange bands
 * between rows of glass, with white strips along the tall side spines. */
function west(w:FrontWall){
 const l=w.length;
 w.wall("westTerracottaCore","terracottaRender","storeOrange",l*.17,l*.862,3.8,47.87,.024);
 w.wall("westDarkSideColumn","charcoalColumn","black",l*.102,l*.174,4.14,47.82,.029);
 w.wall("westernOrangeEnd","terracottaRender","storeOrange",l*.884,l*.985,3.79,47.87,.021);
 w.wall("darkLowerPlinth","darkFoundation","black",.016,l-.011,.13,.70,.024);
 for(const [i,t] of [.088,.23,.365,.54,.678,.82,.925].entries()){
  windows(w,"observedWestGroundWindows"+i,l*(t-.031),l*(t+.031),.65,2.50,w.lod==="near"?2:1,"smokeGlass","black");
 }
 for(let i=0;i<floors;i++){
  const y=first+i*pitch;
  windows(w,"rowOfWestGlazing"+i,l*.237,l*.846,y+.79,y+2.18,w.lod==="near"?8:w.lod==="mid"?4:1,"glass2","black");
  windows(w,"outerWestSashes"+i,l*.086,l*.155,y+.79,y+2.12,w.lod==="near"?2:1,"glass3","black");
  if(w.lod!=="far")w.wall("westernOrangeBandHead"+i,"terracottaBand","terra",l*.206,l*.863,y+2.21,y+2.41,.039);
 }
}
function northwest(w:FrontWall){
 const l=w.length;
 w.wall("returnTerracottaEdge","terracottaRender","storeOrange",.015,l*.247,3.68,47.88,.022);
 w.wall("returnStairReveal","darkStairReveal","black",l*.209,l*.334,3.71,47.89,.025);
 w.wall("returnBase","darkGroundLevel","black",.014,l-.014,.10,.76,.020);
 for(let i=0;i<floors;i++){
  const y=first+i*pitch;
  for(const [j,t] of [.376,.584,.761].entries()){
   windows(w,"returnShortWindows"+i+"."+j,l*(t-.047),l*(t+.047),y+.77,y+2.11,w.lod==="near"?2:1,"glass2","black");
   // The photographed return has irregular darker tiles, not a fully painted side.
   if(w.lod!=="far"&&(i*5+j*3)%11<3)
    w.wall("darkInsert"+i+"."+j,"darkFacadeTile","baseGray",l*(t-.056),l*(t+.054),y+2.14,y+2.48,.041);
  }
 }
}
export const vodoprovodnayaWestCourtTower=observedFrontage({...source,ownerTile:"15/21491/9901",refs:["15/21491/9901"],label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — башня у дворовой диагонали",category:"Дома",
 description:"На открытых западной и северо-западной сторонах белые простенки и широкие ряды тёмного остекления на оранжевых поясах. Входы и скрытые стороны не реконструированы.",
 witnesses:owners,mainInk:"chalk",base:"black",roof:"roof",partNamespace:"archiveSouthwestCourtTower",
 draw(w){
  if(w.edge===11)west(w);
  else if(w.edge===8)northwest(w);
  else if([0,1,7,9,10].includes(w.edge))w.wall("darkVisibleSmallReturn","groundReturn","black",.009,w.length-.008,.11,.73,.021);
  if(w.edge===8||w.edge===11)w.wall("checkedParapet","roofCoping","baseGray",.016,w.length-.016,47.75,48,.025);
 },
});
