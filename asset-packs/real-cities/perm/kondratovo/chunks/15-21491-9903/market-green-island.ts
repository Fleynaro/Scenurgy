import type {Survey,XZ,XYZ} from "../../../../construction/observed-model";
import {rail} from "../../../../construction/street-rail";
import type {AreaTile} from "../../area/types";import {greenContains} from "./kama-public-planting";
/**
 * Rounded traffic-island lawn at the public market junction, distinct from the
 * background crowns behind the shops. The archived green 2515228 is independently
 * visible in the foreground at two stations; it is not an anchor for distant tree trunks.
 * Only the photographed, open street-facing arc is fitted. Never fence the complete
 * parcel simply because it has a map polygon. Absolute rail positions roughly ±1.5m.
 */
export const islandEvidence={
 tile:"15/21491/9903",game:"x3-z-2",green:"2515228",dated:"2025-09-15",
 stations:["1408442277_649011870_23_1759224104","1408443434_649008985_23_1759222397","1408445624_649011477_23_1759222393"],
 lens:{station:0,e:323.967734,n:-149.566510,eye:2.2,yaw:25.16086,pitch:-6.5,hfov:48,width:784,height:480,topM:.8},
 topEdgePixels:[[162,471],[350,414],[518,370],[632,323],[691,279],[676,251],[621,236],[556,220],[492,209],[416,201],[355,199]],
} as const;
/** Survey from upper-rail pixels, without moving the original park polygon or applying
 * the image as a surface texture. Flat-ground height and rail elevation are estimates. */
export function islandRailPath():XZ[]{const v=islandEvidence.lens,d=Math.PI/180,ya=v.yaw*d,p=v.pitch*d,f=v.width/2/Math.tan(v.hfov*d/2);
 return islandEvidence.topEdgePixels.map(([u,t])=>{const right=(u+.5-v.width/2)/f,y=(v.height/2-t-.5)/f,forward=Math.cos(p)-y*Math.sin(p),k=(v.eye-v.topM)/(-Math.sin(p)-y*Math.cos(p));
 return [v.e+k*(forward*Math.sin(ya)+right*Math.cos(ya)),v.n+k*(forward*Math.cos(ya)-right*Math.sin(ya))];});
}
const frac=(n:number)=>n-Math.floor(n);
const jitter=(i:number,j:number,s:number)=>frac(Math.sin(i*132.17+j*77.35+s*91.03)*42701.376);
/** Actual turf boundary/mapping is unchanged. The small blades are a repeatable material-
 * scale representation of visible grass, not an inventory of several hundred plants.
 * No new tree trunks, random benches, people, parked cars or hypothetical street fixtures. */
export function drawKamaIsland(d:Survey,tiles:readonly AreaTile[],game?:string){
 const v=islandEvidence,polys=tiles.find(t=>t.available&&t.key===v.tile)?.streets.find(s=>s.kind==="green"&&s.id===v.green)?.polys;
 if(game&&game!==v.game||!polys?.length)return {publicIslandM:0,publicIslandPosts:0,lawnDetailSamples:0};
 const inside=(p:XZ)=>polys.some(q=>greenContains(q.rings,p[0],p[1])),line=islandRailPath();
 if(!line.every(inside))return {publicIslandM:0,publicIslandPosts:0,lawnDetailSamples:0};
 let length=0,posts=1;for(let i=1;i<line.length;i++){const a=line[i-1]!,b=line[i]!,len=Math.hypot(b[0]-a[0],b[1]-a[1]);length+=len;posts+=Math.max(1,Math.round(len/2.5));
 rail(d,a,b,"kama.green2515228.observedEdge."+i,i>1,v.lens.topM/.85);}
 let samples=0;if(d.lod!=="far"){
  for(let i=0;i<22;i++)for(let j=0;j<29;j++){
   if(d.lod==="mid"&&((i+3*j)%4))continue;
   const e=323.35+i*.57+jitter(i,j,1)*.42,n=-146.03+j*.61+jitter(i,j,2)*.46,p:XZ=[e,n];
   if(!inside(p)||!inside([e-.13,n])||!inside([e+.13,n])||!inside([e,n-.13])||!inside([e,n+.13]))continue;
   samples++;const id="kama.green2515228.turf",nBlades=d.lod==="mid"?2:4;
   for(let k=0;k<nBlades;k++){const a=jitter(i,j,k+4)*Math.PI*2,cs=Math.cos(a),sn=Math.sin(a),w=.012+.025*jitter(i,j,k+9),h=.048+.084*jitter(i,j,k+119),x=e+.081*cs,z=n+.081*sn;
    const rootA:XYZ=[x+w*cs,.006,z+w*sn],rootB:XYZ=[x-w*cs,.006,z-w*sn],head:XYZ=[x+.048*sn,h,z-.048*cs];
    d.tri(id,"publicGrassBlade",jitter(i,j,k+54)>.52?"leaf2":"leaf",rootA,rootB,head,[sn,.3,-cs]);
   }
  }
 }
 return {publicIslandM:+length.toFixed(2),publicIslandPosts:posts,lawnDetailSamples:samples};
}
