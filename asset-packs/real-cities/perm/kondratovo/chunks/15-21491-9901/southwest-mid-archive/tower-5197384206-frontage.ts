import source from "./g5197384206.json";
import {observedFrontage,windows,type FrontWall,type VerifiedSource} from "../../../construction/observed-frontage";

const levels=15, rise=2.90, first=3.48;
const head=.7, sill=1.32;

/** The selected four long planes are visible in paired August/September
 * street views. The small archive setbacks keep separate owners/edges;
 * a painted band must never bridge one as a second wall. */
function appliancePlinth(w:FrontWall, glazing:boolean){
 const l=w.length;
 w.wall("charcoalGroundStorey","darkRenderedBase","black",.009,l-.009,.12,3.54,.022);
 w.wall("brickFoundationBand","terracottaBaseCourse","russet",.012,l-.012,.15,.57,.031);
 if(glazing)for(const [i,t] of [.12,.26,.41,.69,.83].entries())
  windows(w,"groundGlazing"+i,l*(t-.047),l*(t+.047),.76,2.67,w.lod==="near"?2:1,"smokeGlass","black");
}

function southWhiteElevation(w:FrontWall){
 const l=w.length;
 appliancePlinth(w,false);
 // The ground floor has a lighter return under the glazed band. Only
 // the panel visible under the canopy is shown, with no route/anchor claim.
 w.wall("southPaleDoorBay","lightGroundReturn","chalk",l*.372,l*.696,.56,3.47,.038);
 w.wall("visibleSouthDoor","observedPublicGlazedLeaf","door",l*.452,l*.526,.50,2.63,.061);
 w.wall("visibleSouthDoorLight","observedPublicGlazedLeafGlass","glass2",l*.465,l*.512,.72,2.44,.073);
 w.wall("secondGroundGlazing","publicGlazing","glass2",l*.589,l*.664,.83,2.46,.049);
 w.solid("observedFlatCanopy","simpleDoorCanopy","black",l*.528,3.27,l*.35,.178,.44);
 w.wall("leftTerracottaSide","terracottaRender","storeOrange",.008,l*.262,3.54,47.87,.023);
 w.wall("rightTerracottaPier","terracottaRender","storeOrange",l*.827,l*.897,3.54,47.87,.023);
 w.wall("verticalAnthraciteSash","continuousDarkReveal","black",l*.286,l*.388,3.54,47.8,.019);
 for(let i=0;i<levels;i++){
  const y=first+i*rise;
  windows(w,"westCornerSash"+i,l*.075,l*.234,y+head,y+head+sill,w.lod==="near"?2:1,"glass2","black");
  windows(w,"continuousWhiteWallBand"+i,l*.45,l*.791,y+.61,y+2.10,w.lod==="near"?6:w.lod==="mid"?3:1,"glass2","black");
  if(w.lod!=="far")w.wall("narrowDarkSash"+i,"charcoalSash","glass",l*.302,l*.373,y+.65,y+1.94,.054);
 }
}

function terracottaElevation(w:FrontWall){
 const l=w.length;
 appliancePlinth(w,w.edge!==8);
 const short=w.edge===5;
 for(const [j,[lo,hi]] of (short?[[.06,.68],[.79,.995]]:[[.115,.688],[.763,.969]]).entries()){
  w.wall("terracottaField"+j,"masonryRender","storeOrange",l*lo!,l*hi!,3.55,47.88,.023);
 }
 for(let i=0;i<levels;i++){
  const y=first+i*rise;
  const cols=short?[[.113,.272],[.382,.57],[.708,.844]]:[[.135,.24],[.323,.44],[.534,.656],[.768,.877]];
  for(const [j,[lo,hi]] of cols.entries()){
   const from=l*lo!,to=l*hi!;
   windows(w,"terracottaSashes"+i+"."+j,from,to,y+.66,y+2.00,w.lod==="near"?3:1,(i+j)%5===0?"glass":"glass2","black");
   // The scattered pale inserts are paint variations seen in the columns,
   // not glowing windows. A stable sequence avoids a regular checkerboard.
   if(((i*13+j*5+w.edge)%9)<3)
    w.wall("offWhiteInsert"+i+"."+j,"lightFacadeInsert","chalk",from-.13,to+.15,y+2.11,y+2.57,.026);
  }
  if(short&&w.lod!=="far")w.wall("shadowLoggiaLip"+i,"northernLoggiaLip","black",l*.702,l*.875,y+.529,y+.655,.077);
 }
}

export const vodoprovodnayaStripedTower=observedFrontage({...source,ownerTile:"15/21491/9901",refs:["15/21491/9901"],label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — полосатая башня на Водопроводной",category:"Дома",
 description:"Белые простенки, терракотовые поля, тёмный первый этаж и видимая остеклённая дверь на южном фасаде. Источник высоты сохранён.",
 witnesses:["1408474832_648900492_23_1788419701","1408474582_648894112_23_1788419771","1408473619_648901640_23_1758790477","1408473051_648892188_23_1788419804"],
 mainInk:"chalk",base:"black",roof:"roof",partNamespace:"archiveSouthwestStripedTower",
 draw(w){
  if(w.edge===13)southWhiteElevation(w);
  else if([2,5,8].includes(w.edge))terracottaElevation(w);
  else if([0,1,3,4,6,9,10,11,12,14,15].includes(w.edge))appliancePlinth(w,false);
  if([2,5,8,13].includes(w.edge))w.wall("parapet","plainRoofCoping","baseGray",.014,w.length-.014,47.77,48,.025);
 },
});
