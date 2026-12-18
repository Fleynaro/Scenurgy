import {Survey,type XZ,type XYZ} from "../../../../construction/observed-model";
import {marketCrossingId,marketCrossingCell} from "../reviewed-crossing-owners";
import {trafficCrossingPole} from "../../../../signs/public-signal";
import type {AreaTile} from "../../area/types";

/** A 2025 ordinary public zebra at the market, NOT the map's regulator label position.
 * The more distant map-regulator knot is useful to find the junction, not to place a pole.
 * E/N use one calibrated city frame; pole position is a four-view fit (approximate), not a survey. */
export const publicMarketCrossing={
 sourceTile:"15/21491/9903",gameCell:marketCrossingCell,sourceAxis:marketCrossingId,road:"13565979",
 pole:{east:341.71,north:-120.30,vehicleYaw:320,pedestrianYaw:235,signHeight:4.28,greenHeight:3.02,pedRedHeight:2.52},
 principal:[392,240] as const,size:[784,480] as const,
 witnesses:[
  {station:"1408443434_649008985_23_1759222397",en:[335.444738,-120.941615],yaw:80.019045,pixel:[468,302]},
  {station:"1408442277_649011870_23_1759224104",en:[323.967734,-149.566510],yaw:31.819734,pixel:[385,270]},
  {station:"1408444037_649010927_23_1759224098",en:[341.422731,-140.209370],yaw:3.0067369,pixel:[347,325]},
  {station:"1408445624_649011477_23_1759222393",en:[357.162984,-145.665480],yaw:-29.4538820,pixel:[377,285]},
 ],
 uncertaintyM:1.0,phase:"Static phase in 2025 archive: green vehicle lens, red pedestrian lens. No controller timing.",
 paint:"White/yellow public crossing. Outer stripes and wear are estimated where obscured."
} as const;
/** Same stable owner in full and streaming modes. Keep all traffic independently attached to the original street.
 * The crossing painting is conservative within the input centreline-derived asphalt footprint.
 * The opposite pole is visible, but its head arrangement has not been independently established. */
export function drawPublicMarketCrossing(d:Survey,tiles:readonly AreaTile[],owner?:string){
 const c=publicMarketCrossing;
 if(owner&&owner!==c.gameCell)return 0;
 const tile=tiles.find(t=>t.key===c.sourceTile&&t.available);
 const f=tile?.streets.find(f=>f.id===c.sourceAxis&&f.kind==="crossing");
 if(!f?.lines?.[0]?.length||!tile?.streets.some(f=>f.id===c.road&&f.kind==="road"))return 0;
 const line=f.lines[0],a=line[0]!,b=line.at(-1)!,len=Math.hypot(b[0]-a[0],b[1]-a[1]);
 const across:XZ=[(b[0]-a[0])/len,(b[1]-a[1])/len],travel:XZ=[across[1],-across[0]];
 const prefix="kama.cross9103586",centre:XZ=[335.40,-123.94];
 const P=(u:number,v:number):XYZ=>[centre[0]+across[0]*u+travel[0]*v,.045,centre[1]+across[1]*u+travel[1]*v];
 for(let i=0;i<15;i++){
  const u=(i-7)*.455,w=.195+.007*Math.sin(i*2),v=1.643+.035*Math.cos(i*1.71);
  d.quad(prefix+".stripe."+i,"trafficPaint",i%2?"roadPaintErodedYellow":"roadPaintHistoricWhite",P(u-w,-v),P(u+w,-v),P(u+w,v),P(u-w,v),[0,1,0]);
 }
 trafficCrossingPole(d,prefix+".marketSidePole",c.pole);
 return 1;
}
