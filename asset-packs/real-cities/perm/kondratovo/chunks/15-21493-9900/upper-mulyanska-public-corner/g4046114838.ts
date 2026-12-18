import source from "./g4046114838.source.json";
import {observedFrontage,type FrontWall,type VerifiedSource} from "../../../construction/observed-frontage";

const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
function pane(w:FrontWall,key:string,l:number,r:number,b:number,t:number,wide=false){
 const d=.075,e=.043;
 w.wall(key+".glass","viewMulyanskaGlazing","glass2",l,r,b,t,d+.002);
 if(w.lod==="far")return;
 w.wall(key+".left","viewMulyanskaFrame","frame",l-e,l,b-e,t+e,d);
 w.wall(key+".right","viewMulyanskaFrame","frame",r,r+e,b-e,t+e,d);
 w.wall(key+".top","viewMulyanskaFrame","frame",l,r,t,t+e,d);
 w.wall(key+".bottom","viewMulyanskaFrame","frame",l,r,b-e,b,d);
 if(wide&&w.lod==="near")for(let i=1;i<4;i++){
  const u=l+(r-l)*i/4;
  w.wall(key+".bar"+i,"viewMulyanskaMullion","frame",u-.02,u+.02,b,t,d+.009);
 }
}
export const owner=observedFrontage(ref,{
 heading:"2-я Мулянская: кремовая башня и пристроенный корпус",category:"Дома",
 description:"Общий владелец, две оригинальные части 60 и 15 м. На видимых уличных гранях светлые панели и винно-кирпичные угловые лоджии, внизу светлая пристройка с витражами. Неизвестные входы, реклама и стороны опущены.",
 witnesses:[
  "1408601989_648825345_23_1603099404","1408600666_648825912_23_1758367531","1408601394_648828833_23_1758367522",
  "1408604003_648823672_23_1727949834","1408603740_648823763_23_1603099677","1408604887_648828533_23_1727877619",
 ],
 mainInk:"civicCream",base:"seamConcrete",roof:"weatheredAnthraciteRoof",partNamespace:"archiveUpperMulyanskaPublicTower",useFacadeBudget:true,
 draw(w,mode){
  if(mode==="archive")return;
  const L=w.length,edge=w.edge;
  if(w.part==="4046114838-0"){
   // Short western corners are part of the survey, not extruded boxes.
   const corner=edge===0||edge===2;
   if(!corner&&edge!==1&&edge!==3&&edge!==7)return;
   const nearEdge=(edge===1||edge===7),bars=nearEdge?[[.018,.276],[.727,.983]]:edge===3?[[.035,.308]]:[[.017,.983]];
   for(let f=0;f<18;f++){
    const y=5.28+f*2.99;
    for(const [j,[l,r]] of bars.entries()){
     w.wall("wineLoggia."+f+"."+j,"viewMulyanskaRussetSpandrel","russet",L*l!,L*r!,y,y+.89,.054);
     pane(w,"winePane."+f+"."+j,L*l!+.065,L*r!-.065,y+.90,y+2.36,true);
    }
    if(!corner&&w.lod!=="far")for(const [i,t] of (edge===3?[.48,.67,.85]:[.415,.585]).entries()){
     const u=L*t,m=f%4===0?.73:.58;
     pane(w,"plasterPane."+f+"."+i,u-m,u+m,y+1.12,y+2.31);
    }
   }
   if(edge===7||edge===1)w.wall("retailShadowLine","viewMulyanskaStreetFascia","russet",.035,L-.035,3.54,4.35,.067);
   if(w.lod!=="far"&&!corner)for(const [i,f] of [.16,.34,.51,.68,.85].entries()){
    const x=L*f;pane(w,"shopfront"+i,x-1.10,x+1.10,1.08,3.38,true);
   }
   return;
  }
  if(edge!==3&&edge!==4&&edge!==6)return;
  w.wall("palePodium","viewMulyanskaPublicPodium","chalk",.021,L-.021,.46,14.95,.016);
  if(edge===6)w.wall("publicBrickBelt","viewMulyanskaPublicBrickBelt","russet",.022,L-.022,.46,1.13,.032);
  const bays=Math.max(2,Math.min(11,Math.floor(L/3.15)));
  for(let f=0;f<3;f++){
   const h=1.35+f*3.94;
   for(let i=0;i<bays;i++){
    const u=L*(i+.54)/bays,d=Math.min(.76,L/(bays*3));
    if(w.lod==="far"&&i%2===1)continue;
    pane(w,"publicPane"+f+"."+i,u-d,u+d,h,h+1.86);
   }
  }
 },
});
