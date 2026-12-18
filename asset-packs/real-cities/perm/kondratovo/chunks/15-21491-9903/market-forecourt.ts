import type {Ink,Survey,XZ,XYZ} from "../../../../construction/observed-model";
import type {AreaTile} from "../../area/types";

const tile="15/21491/9903";
const lot="209743";
export const marketForecourtCell="x4-z-3";
const date="2025-09-15";
const close="1408450348_649021133_23_1759224380";
const source=[close,"1408451410_649018708_23_1759222383"] as const;

/**
 * This source lot predates the separate photographic interpretation. The
 * first witness directly resolves the paint and public asphalt. The second
 * confirms the public commercial forecourt only; it does not independently
 * read the accessible symbols. Do not reuse the outer lot as verified stalls.
 */
export const marketForecourtEvidence={
 tile,lot,date,streetSideViews:source,markingViews:[close],
 stripeLimits:[
  [[397.56,-229.54],[400.30,-228.71]],
  [[398.08,-231.41],[401.45,-230.62]],
  [[398.90,-234.21],[403.12,-233.24]],
 ],
 // A southern partly hidden stroke and neighbouring crosswalk are outside
 // or too close to the archived edge under camera/eye-height uncertainty.
 // Do not stretch or guess them merely to complete a drawn parking row.
 stencilCenters:[[399.12,-232.70],[400.48,-235.48]],
} as const;

type Slot=Readonly<{
 id:string;position:XYZ;yawDegrees:number;tile:string;sourceAreaId:string;
 evidence:"observed-reserved-marking";date:string;source:readonly string[];
 access:"reserved-accessible";autoPlace:false;yawEvidence:string;
 footprintCheck:Readonly<{lengthM:number;widthM:number;kind:"conservative-test-envelope"}>;
 uncertainty:Readonly<{centreM:number;headingDegrees:number;boundaries:string}>;
}>;
/**
 * Two independent virtual poses, not cars, code-defined stall size or new
 * permissions. Fit them inside the published public lot while preserving both
 * real painted locations. Forward means toward the observed eastern curb;
 * the photo does not establish an enforced direction for parking.
 */
export const marketForecourtSlots=[
 {id:"kamskaya-209743-reserved-north",position:[400.06,.027,-232.48],yawDegrees:79,tile,sourceAreaId:lot,evidence:"observed-reserved-marking",
  date,source:[close],access:"reserved-accessible",autoPlace:false,yawEvidence:"Local stall stripes; orientation points toward the photographed east curb.",
  footprintCheck:{lengthM:3.8,widthM:1.62,kind:"conservative-test-envelope"},
  uncertainty:{centreM:1.2,headingDegrees:18,boundaries:"Only a near archived photograph resolves this protected stripe and symbol; dimensions not surveyed."}},
 {id:"kamskaya-209743-reserved-south",position:[401.64,.027,-234.96],yawDegrees:77,tile,sourceAreaId:lot,evidence:"observed-reserved-marking",
  date,source:[close],access:"reserved-accessible",autoPlace:false,yawEvidence:"Local stall stripes; orientation points toward the photographed east curb.",
  footprintCheck:{lengthM:3.8,widthM:1.62,kind:"conservative-test-envelope"},
  uncertainty:{centreM:1.2,headingDegrees:18,boundaries:"Near archived symbol; southern stripe is eroded and incomplete. Not a repainted official marking."}},
] as const satisfies readonly Slot[];

/**
 * Short raised-paint quads above the untouched lot plane, in ENU metres.
 * @param d Existing Survey drawing batch, any native LOD.
 * @param id Stable semantic component ID.
 * @param ink Procedural paint material.
 * @param a First measured paint endpoint, east and north.
 * @param b Last measured paint endpoint, east and north.
 * @param w Approximate visible paint width in metres.
 */
function stripe(d:Survey,id:string,ink:Ink,a:XZ,b:XZ,w:number){
 const e=b[0]-a[0],n=b[1]-a[1],l=Math.hypot(e,n);
 if(l<.0001)return;
 const offset=(p:XZ,sign:number):XYZ=>[p[0]-n/l*w*.5*sign,.043,p[1]+e/l*w*.5*sign];
 d.quad(id,"parkingPaint",ink,offset(a,-1),offset(b,-1),offset(b,1),offset(a,1),[0,1,0]);
}
/**
 * Portable line-manifold accessibility symbol; dimensions and abrasion are
 * approximate and never derived from a copied raster.
 * @param d Material/semantic drawing batch.
 * @param id Stable prefix of this unique measured location.
 * @param centre East/north metres at the stencil center.
 * @param yaw Geographic facing of the painted symbol in clockwise degrees.
 */
function accessibilityPaint(d:Survey,id:string,centre:XZ,yaw:number){
 const a=yaw*Math.PI/180,f:XZ=[Math.sin(a),Math.cos(a)],t:XZ=[Math.cos(a),-Math.sin(a)];
 const p=(u:number,v:number):XZ=>[centre[0]+u*t[0]+v*f[0],centre[1]+u*t[1]+v*f[1]];
 const stroke=(end:string,x:XZ,y:XZ,w=.04)=>stripe(d,id+"."+end,"roadPaintFadedWhite",p(...x),p(...y),w);
 const segment=(u:number,v:number,r:number,start:number,length:number,count:number,end:string,width:number)=>{
  const at=(i:number):XZ=>[u+r*Math.cos(start+length*i/count),v+r*Math.sin(start+length*i/count)];
  for(let i=0;i<count;i++)stroke(end,at(i),at(i+1),width);
 };
 segment(-.065,-.14,.28,.12,Math.PI*1.87,d.lod==="near"?20:d.lod==="mid"?14:9,"wheel",.044);
 segment(.01,.37,.054,0,2*Math.PI,d.lod==="near"?12:8,"head",.031);
 stroke("torso",[.01,.27],[.085,.02]);
 stroke("arm",[.036,.165],[.27,.165]);
 stroke("thigh",[.085,.022],[.282,.022]);
 stroke("shin",[.282,.022],[.365,-.18]);
 stroke("foot",[.365,-.18],[.467,-.14],.033);
}
/**
 * Draw only photo-supported pavement paint. Archived parking polygon, traffic
 * controls and playable clearance remain unchanged; vehicles are never drawn.
 * @param d Existing native paint batch.
 * @param tiles Source archive tile or its clipped gameplay-cell element.
 * @param cell Optional gameplay owner key. Full context omits it.
 * @returns Visible marked features and invisible pose count, not legal capacity.
 */
export function drawMarketForecourt(d:Survey,tiles:readonly AreaTile[],cell?:string){
 if(cell&&cell!==marketForecourtCell||
    !tiles.some(t=>t.available&&t.key===tile&&t.streets.some(f=>f.kind==="parking"&&f.id===lot&&f.polys?.length))){
  return {marketPaintStripes:0,marketReservedStencils:0,marketVirtualPoses:0};
 }
 for(const [i,[a,b]] of marketForecourtEvidence.stripeLimits.entries())
  stripe(d,"market.209743.separator."+i,"roadPaintFadedWhite",a,b,.085);
 for(const [i,c] of marketForecourtEvidence.stencilCenters.entries())
  accessibilityPaint(d,"market.209743.accessible."+i,c,marketForecourtSlots[i]?.yawDegrees??79);
 return {marketPaintStripes:3,marketReservedStencils:2,marketVirtualPoses:2};
}
