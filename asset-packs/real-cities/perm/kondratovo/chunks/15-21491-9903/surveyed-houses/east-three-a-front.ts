import type {Survey,Ink,XZ,XYZ} from "../../../../../construction/observed-model";
import {crown} from "../../../../../construction/street-plants";
import {sourcePoint} from "../../../coords";
import source from "./east-three-a.json";

const ring=source.parts[0]!.rings[0]!.map(([x,z])=>sourcePoint(source.anchorTile[1]!,x!/source.units,z!/source.units,source.anchorTile[0]!));
const x=ring.map(p=>p[0]),z=ring.map(p=>p[1]);
const cardOrigin:XZ=[(Math.max(...x)+Math.min(...x))/2,(Math.max(...z)+Math.min(...z))/2];
export const threeANorthEntries=new Map(source.doors.map(door=>{
  const [a,b]=[ring[door.edge]!,ring[door.edge+1]!],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const t:XZ=[(b[0]-a[0])/length,(b[1]-a[1])/length],n:XZ=[-t[1],t[0]];
  const q=sourcePoint(source.anchorTile[1]!,door.point[0]!/source.units,door.point[1]!/source.units,source.anchorTile[0]!);
  const u=t[0]*(q[0]-a[0])+t[1]*(q[1]-a[1]);
  const onWall:XZ=[a[0]+u*t[0],a[1]+u*t[1]];
  return [door.edge,{t,n,u,onWall}] as const;
}));

// Front and back limits of the observed bed under the bay between entries.
// They remain wholly landward of the original 14816743 road's south edge.
export const threeACourtyardGarden=[[329.66,-463.82],[337.64,-464.42],[337.54,-466.28],[329.61,-465.52]] as const;
export const threeAApproaches=[
 {edge:24,walk:"10071020",end:[327.46,-464.31],next:[327.46,-459.55]},
 {edge:30,walk:"1701758",end:[340.48,-465.26],next:[340.79,-460.50]},
] as const;

/** Two caps continue the original pedestrian lines to the mapped porch steps.
 * The bed, fence and vegetation are separate pickable surfaces owned by this
 * one facade, inside the adjacent strip, not another city-block road ribbon. */
export function drawThreeACourtyard(d:Survey,centered=false){
  const [ox,oz]=centered?cardOrigin:[0,0],stem="kondratovo.105898418.court",
    at=([u,v]:XZ,y:number):XYZ=>[u-ox,y,v-oz];
  const [a,b,c,k]=threeACourtyardGarden;
  d.quad(stem+".bed","gardenBed","soil",at(a,.043),at(b,.043),at(c,.043),at(k,.043),[0,1,0]);
  for(const entry of threeAApproaches){
    const {t,n,onWall}=threeANorthEntries.get(entry.edge)!;
    const lip:XZ=[onWall[0]+1.93*n[0],onWall[1]+1.93*n[1]];
    const [u,v]=entry.end,[nu,nv]=entry.next;
    const dx=nu-u,dz=nv-v,len=Math.hypot(dx,dz),wide:XZ=[dz*.8/len,-dx*.8/len];
    const p=(u:number,v:number,t:XZ,s:number):XZ=>[u+t[0]*s,v+t[1]*s];
    d.quad(stem+".porchWalk."+entry.walk,"walkConnector","footwayLinkPaving",
      at(p(lip[0],lip[1],t,.88),.052),at(p(u,v,wide,1),.052),
      at(p(u,v,wide,-1),.052),at(p(lip[0],lip[1],t,-.88),.052),[0,1,0]);
  }
  if(d.lod==="far")return;

  const len=Math.hypot(b[0]-a[0],b[1]-a[1]),t:XZ=[(b[0]-a[0])/len,(b[1]-a[1])/len],n:XZ=[t[1],-t[0]];
  const stalk=(s:number,depth:number,y:number):XYZ=>at([a[0]+s*t[0]+depth*n[0],a[1]+s*t[1]+depth*n[1]],y);
  d.box(stem+".bedFenceRail","gardenPicketRail","weatheredGreenRoof",stalk(len*.5,.014,.134),t,n,len-.04,.060,.038);
  const paints=["storeOrange","blue","weatheredGreenRoof","faceGreen","blue","red","weatheredGreenRoof"] as const;
  const count=d.lod==="near"?43:17;
  for(let i=0;i<count;i++){
    const u=.073+(len-.146)*i/(count-1),h=.20+.05*Math.sin(i*1.33)+.025*Math.cos(i*.81);
    d.box(stem+".bedPicket."+i,"gardenPicket",paints[(i+(i>>2))%paints.length]!,
      stalk(u,.015,h*.5+.039),t,n,d.lod==="near"?.071:.138,h,.034);
  }
  for(const [i,s] of [0.27,.85,1.50,2.19,2.88,3.54,4.25,4.97,5.75,6.51,7.26].entries()){
    const depth=.56+.16*Math.cos(i*1.42),size=.33+.13*Math.cos(i*1.06);
    crown(d,stem+".bedLeaf."+i,i%3===0?"leaf2":"leaf",stalk(s,depth,size),size*1.24,size*.75,size*.91,i+32,true);
    if(d.lod==="near"&&i%4!==2){
      const ink:Ink=(["red","violet","storeOrange","bloom"] as const)[i%4]!;
      crown(d,stem+".bedBloom."+i,ink,stalk(s-.08,depth+.045,size*1.70),.097,.049,.118,i+16,true);
    }
  }
  // Strongest measured vertical in the garden: one rounded clipped shrub.
  const shrubDepth=1.05,shrubOffset=2.10;
  for(const [i,[ds,dy,rz]] of [[0,.76,.43],[-.27,.63,.36],[.24,.55,.31]].entries())
    crown(d,stem+".bedShrub."+i,i===1?"canopyOlive":"leaf",stalk(shrubOffset+ds!,shrubDepth,dy!),.58,dy!*.71,rz!,i*15+38,true);
}
