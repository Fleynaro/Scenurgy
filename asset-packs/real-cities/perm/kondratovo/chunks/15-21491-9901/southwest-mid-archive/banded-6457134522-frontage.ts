import source from "./g6457134522.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

export const shosseynayaBandedFrontage=observedFrontage({...source,ownerTile:"15/21491/9901",refs:["15/21491/9901"],label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — полосатый кирпичный корпус на Шоссейной",category:"Дома",
 description:"Контрастные ряды кладки и одна пара наблюдаемых синих створок под низкой кровлей.",
 witnesses:["1408454190_648886309_23_1758789333","1408456504_648884467_23_1758789340"],
 mainInk:"russet",base:"seamConcrete",roof:"fadedZincRoof",partNamespace:"archiveSouthwestBanded",
 draw(w){
  if(w.edge!==3&&w.edge!==0)return;
  const l=w.length;
  w.wall("paintedBlueFascia","metalRoofFascia","darkBlue",.014,l-.014,2.69,2.994,.036);
  // West-facing double-leaf opening from the first station. The rest of the
  // visible brickwork retains the pale courses, not copied surface pixels.
  const gate=w.edge===3;const L=l*.392,R=l*.76;
  for(let i=0,n=w.lod==="far"?2:4;i<n;i++){
   const y=.70+i*(n===2?.76:.43);
   if(gate){w.wall("paleCourseLeft"+i,"paleMasonryCourse","pale",.004,L,y,y+.116,.019);w.wall("paleCourseRight"+i,"paleMasonryCourse","pale",R,l-.004,y,y+.116,.019);}
   else w.wall("paleCourse"+i,"paleMasonryCourse","pale",.003,l-.003,y,y+.116,.019);
  }
  if(!gate)return;
  w.wall("blueGateFrame","observedServiceGateFrame","black",L-.035,R+.035,.10,2.37,.043);
  w.wall("blueGateLeaf","observedServiceGate","darkBlue",L,R,.14,2.33,.053);
  const c=(L+R)/2;
  if(w.lod!=="far")w.wall("blueGateLeafJoin","observedGateJoint","black",c-.016,c+.016,.16,2.31,.064);
  if(w.lod==="near")for(const [i,x] of [L+.12,R-.12].entries()){
   w.wall("blueGateLowHinge"+i,"observedGateHinge","zinc",x-.06,x+.06,.42,.49,.068);
   w.wall("blueGateTopHinge"+i,"observedGateHinge","zinc",x-.06,x+.06,1.93,2.00,.068);
  }
 },
});
