import source from "./g105865500.source.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";

const refs=["15/21490/9902","15/21491/9902"];
const entrance=[{id:"2309446",at:[221.306,400.081],piece:"west",edge:2},
 {id:"2309445",at:[239.397,407.381],piece:"west",edge:2},
 {id:"2309444",at:[255.940,414.365],piece:"east",edge:3}] as const;
export const kamskayaCourtMappedEntrances=entrance;
function doorU(d:typeof entrance[number]){
 const q=source.parts.find(p=>p.id.endsWith(d.piece))!.polys[0]!.rings[0]!,a=q[d.edge]!,b=q[(d.edge+1)%q.length]!;
 const x=b[0]!-a[0]!,z=b[1]!-a[1]!;
 return ((d.at[0]-a[0]!/100)*x+(d.at[1]-a[1]!/100)*z)/Math.hypot(x,z);
}
export const kamskayaLongApartment=observedFrontage({...source,ownerTile:source.sourceTile,refs,label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — трёхэтажный двор на Камской",
 category:"Дома",
 description:"Светлый кирпич, разнородные синие и серые балконы; три существующих подъезда на архивных точках.",
 witnesses:["1408431665_648955254_23_1691908304","1408432160_648955030_23_1691908306","1408431158_648955501_23_1691908303",
  "1408435447_648954608_23_1789966972","1408434815_648953940_23_1691908312"],
 mainInk:"pale",base:"seamConcrete",roof:"weatheredAnthraciteRoof",
 partNamespace:"archiveKamskayaCourtApartment",
 draw(w,m){
  if(m==="archive")return;
  const isWest=w.part.endsWith("west"),onNorth=w.edge===(isWest?2:3),L=w.length;
  if(!onNorth)return;
  w.wall("cornice","brickCornice","warmBand",0,L,8.75,8.99,.042);
  w.wall("lowMasonryBand","masonryBelt","panelConcrete",0,L,.47,.74,.026);
  const local=entrance.filter(d=>w.part.endsWith(d.piece)).map(d=>({d,u:doorU(d)}));
  for(const {d,u} of local){
   w.wall("entry"+d.id+".darkReveal","mappedApartmentEntrance","black",u-.57,u+.57,.11,2.38,.043);
   w.wall("entry"+d.id+".leaf","mappedApartmentEntrance","door",u-.49,u+.49,.18,2.28,.064);
   w.solid("entry"+d.id+".hood","entryCanopy","weatheredAnthraciteRoof",u,2.54,1.52,.08,.51);
   for(const [j,y] of [3.58,6.35].entries()){
    windows(w,"stair"+d.id+"."+j,u-.36,u+.36,y,y+1.25,1,"glass2","baseGray");
   }
  }
  const bays=isWest?10:7;
  for(let i=0;i<bays;i++){
   const u=L*(i+.54)/bays;
   if(local.some(d=>Math.abs(d.u-u)<1.07))continue;
   for(const [f,y] of [1.01,3.83,6.57].entries()){
    const feature=isWest?[1,4,8].includes(i):[1,5].includes(i);
    const y0=y+(i%4===0?.025:0),width=f===0?1.39:1.26;
    windows(w,"apartment"+i+"."+f,u-width/2,u+width/2,y0,y0+1.27,2,i%5===1?"smokeGlass":"glass3","frame");
    if(!feature||f===0)continue;
    const bw=i%3===0?1.47:1.70,bottom=y-.27;
    const siding=i%4===0?"painted":i%3===1?"blue":"baseGray";
    w.solid("balcony"+i+"."+f+".slab","balconySlab","panelConcrete",u,bottom,bw,.10,.55);
    w.wall("balcony"+i+"."+f+".fill","balconyParapet",siding==="painted"?"shutterJoint":siding,u-bw*.5,u+bw*.5,bottom+.039,bottom+.94,.55);
    if(w.lod!=="far"){
     for(const sign of [-1,1])w.solid("balcony"+i+"."+f+".side"+sign,"balconyEndRail","shutterJoint",
      u+sign*(bw*.5-.028),bottom+.43,.049,.79,.51);
     if((i+f)%3!==0){
      w.wall("balcony"+i+"."+f+".enclosed","balconyGlazing","smokeGlass",u-bw*.5,u+bw*.5,bottom+.92,bottom+1.90,.542);
      for(let j=1,n=w.lod==="near"?4:2;j<n;j++){
       const x=u+bw*(j/n-.5);
       w.wall("balcony"+i+"."+f+".pane"+j,"balconyMullion","shutterJoint",x-.025,x+.025,bottom+.92,bottom+1.90,.563);
      }
     }
    }
   }
  }
 },
});
