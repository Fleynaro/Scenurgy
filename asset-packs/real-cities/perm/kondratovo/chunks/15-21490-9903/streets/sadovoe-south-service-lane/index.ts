import type {Survey,XYZ,XZ,Ink} from "../../../../../../construction/observed-model";
import type {AreaTile,CM} from "../../../../area/types";

export const sadovoeSouthServiceLaneEvidence={
  sourceTile:"15/21490/9903",road:"12000255",cell:"x-1-z-4",
  nearbyPavedAccess:"19480169",
  views:[
    "1408407297_649030778_23_1759225511",
    "1408409492_649031856_23_1759225505",
  ],
  // Only the photographed inner straight. All intersections, the
  // next street's shoulder and the east run remain in the base scene.
  firstM:1.75,lastM:44.65,archiveWidthM:6.5,
} as const;
const a:XZ=[-74.63,-336.67],b:XZ=[-21.30,-339.21];
const L=Math.hypot(b[0]-a[0],b[1]-a[1]);
const t:XZ=[(b[0]-a[0])/L,(b[1]-a[1])/L],n:XZ=[-t[1],t[0]];
const Y=.034,patchY=.043,UP:XYZ=[0,1,0];
const tag="sadovoe.southService.12000255.";

type Course = readonly [metres:number,left:number,right:number];
/** A small cross profile in physical metres on the validated source line.
 * Edges remain inside its existing 6.50 m ribbon at every sample. Irregular
 * grit transitions are allowed in Near; neither the asphalt platform nor its
 * source join height/mesh/colliders move. */
const courses:readonly Course[]=[
  [1.75,-.54,.59], [3.95,-2.16,2.52], [8.14,-3.02,2.97],
  [13.35,-3.08,2.83], [18.95,-3.02,3.10],
  [23.80,-3.12,3.02], [27.77,-2.95,2.87],
  [32.09,-2.93,2.82], [35.34,-2.50,2.59], [38.10,-2.38,2.72],
  [40.82,-2.12,2.31], [43.06,-.99,1.58], [44.65,-.33,.79],
];
type Patch = Readonly<{key:string;ink:Ink;xy:readonly XZ[];detail:boolean}>;
/** Surface remains a dry mineral/asphalt dressing. Darker material is not a
 * persistent puddle, depression collider, tracks from the panorama's parked
 * cars or a different road class. The solid polygons use independent colours
 * because both eyes see a coarse patched surface rather than a texture stripe. */
const wear:readonly Patch[]=[
  {key:"oldBitumenWest",ink:"roadWearDry",xy:[[8.10,-1.92],[10.61,-2.40],[13.93,-1.63],[15.42,-.49],[13.46,.01],[10.12,-.55]],detail:false},
  {key:"brokenPaleSeal",ink:"roadWingTarmac",xy:[[16.61,.39],[19.12,-.28],[21.50,.10],[22.90,1.35],[20.82,2.02],[17.86,1.72]],detail:false},
  {key:"patchedOuterHalf",ink:"roadWearDark",xy:[[24.55,-1.89],[26.30,-2.59],[28.17,-2.49],[31.03,-1.66],[30.13,-.55],[27.87,-.37]],detail:false},
  {key:"fadedAsphaltEast",ink:"roadWingTarmac",xy:[[34.55,.61],[36.32,.16],[39.22,.42],[41.81,1.08],[40.16,1.79],[37.83,1.62],[36.61,1.83]],detail:false},
  {key:"smallWestChips",ink:"roadWearDark",xy:[[6.31,1.06],[8.02,.91],[9.33,1.45],[8.49,2.06],[7.34,1.88]],detail:true},
  {key:"smallMiddleChip",ink:"roadWearDark",xy:[[20.02,-1.71],[21.73,-1.96],[22.30,-1.57],[21.47,-1.03],[20.25,-1.12]],detail:true},
  {key:"pinchedPaleChip",ink:"roadWingTarmac",xy:[[28.18,1.36],[29.21,1.05],[30.64,1.41],[30.43,2.23],[29.10,2.38]],detail:true},
];
const K=sadovoeSouthServiceLaneEvidence;
const farStations=[0,2,4,6,9,12] as const;
const midStations=[0,1,2,4,5,7,9,10,12] as const;

/** @param p A point in archived ENU cm. @returns Metres along/across the
 * explicit oriented source segment. Shortened runtime copies give the same
 * frame, not a rescaled or shifted surface. */
function project(p:CM):XZ{
  const x=p[0]/100-a[0],z=p[1]/100-a[1];
  return [x*t[0]+z*t[1],x*n[0]+z*n[1]];
}
/** @param s Metres along source edge. @param v Signed distance left.
 * @param y Vertical dressing height. @returns Original world-space XYZ. */
function place(s:number,v:number,y:number):XYZ{
  return [a[0]+s*t[0]+v*n[0],y,a[1]+s*t[1]+v*n[1]];
}
/** @param lines Exact or already game-cell-clipped archive lines.
 * @returns Whether they still cover the entire observed straight.
 * The tight lateral tolerance admits cm rounding at clipped endpoints but
 * rejects a same-ID moved line and prevents a patch spanning a missing link. */
function supports(lines:readonly (readonly CM[])[]){
  const tabs: XZ[]=[];
  for(const line of lines)for(let i=1;i<line.length;i++){
    const [u,v]=project(line[i-1]!),[p,q]=project(line[i]!);
    if(Math.max(Math.abs(v),Math.abs(q))>.026)continue;
    const lo=Math.max(0,Math.min(u,p)),hi=Math.min(L,Math.max(u,p));
    if(hi-lo>.04)tabs.push([lo,hi]);
  }
  let covered=K.firstM+.035;
  for(const [lo,hi] of tabs.sort((x,y)=>x[0]-y[0])){
    if(lo>covered+.035)break;
    covered=Math.max(covered,hi);
  }
  return covered>=K.lastM-.035;
}
/** Chamfer the coarse polygon of each old repair in the nearer tiers so
 * its silhouette reads as crumbled aggregate instead of a painted symbol.
 * The interpolated edge stays inside the same validated-width footprint. */
function repairEdge(points:readonly XZ[]):readonly XZ[]{
  return points.flatMap((p,i)=>{
    const prev=points[(i+points.length-1)%points.length]!;
    const next=points[(i+1)%points.length]!;
    const closer=(a:XZ,m:number):XZ=>[p[0]+(a[0]-p[0])*m,p[1]+(a[1]-p[1])*m];
    // Different chip lengths on both sides prevent an even manufactured bevel.
    return [closer(prev,i%2===0?.12:.19),closer(next,i%3===0?.15:.1)];
  });
}
/** @param survey Native Gallery geometry batch. @param tiles Existing area
 * data, no additional reads or providers. @param cell Optional native cell
 * ID; all vertices belong to one physical game cell. @param mode Preserve
 * the Archive edition with no additional geometry.
 * @returns Only actual drawn surface area and material patch count. */
export function drawSadovoeSouthServiceLane(
  survey:Survey,tiles:readonly AreaTile[],cell?:string,mode:"panorama"|"archive"="panorama",
){
  const empty={southServiceLaneRoad:0,southServiceLaneAreaM2:0,southServiceLaneWearPatches:0};
  if(mode==="archive"||(cell!==undefined&&cell!==K.cell))return empty;
  const tile=tiles.find(q=>q.available&&q.key===K.sourceTile);
  const road=tile?.streets.find(q=>q.id===K.road&&q.kind==="road"&&q.cls==="7");
  if(!road?.lines||!supports(road.lines))return empty;
  const path=survey.lod==="near"?courses:(survey.lod==="mid"?midStations:farStations).map(i=>courses[i]!);
  let area=0,patches=0;
  for(let i=1;i<path.length;i++){
    const [u,p,q]=path[i-1]!,[v,r,w]=path[i]!;
    survey.quad(tag+"dressedSubstrate","stableMineralRoadSurface","vergeDirtTread",
      place(u,p,Y),place(v,r,Y),place(v,w,Y),place(u,q,Y),UP);
    area+=(v-u)*((q-p)+(w-r))*.5;
  }
  for(const p of wear){
    if(p.detail&&survey.lod==="far")continue;
    const points=(survey.lod==="near"?repairEdge(p.xy):p.xy).map(([u,v])=>place(u,v,patchY)),origin=points[0]!;
    for(let i=1;i+1<points.length;i++)
      survey.tri(tag+p.key,"weatheredAsphaltPatch",p.ink,origin,points[i]!,points[i+1]!,UP);
    patches++;
  }
  return {southServiceLaneRoad:1,southServiceLaneAreaM2:+area.toFixed(3),southServiceLaneWearPatches:patches};
}
