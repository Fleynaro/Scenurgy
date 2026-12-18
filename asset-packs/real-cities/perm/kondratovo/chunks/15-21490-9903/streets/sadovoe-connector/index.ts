import type {Survey,XYZ,XZ,Ink} from "../../../../../../construction/observed-model";
import type {AreaTile} from "../../../../area/types";
import data from "./surfaces.generated.json";

export const sadovoeConnectorCell=data.cell;
/** One photographed cross-drive. Its immutable source road and return lanes
 * retain their topology; only this separately intended surface detail is new. */
export const sadovoeConnectorEvidence={
 sourceRoad:"15231247",sourceTile:"15/21490/9903",joinRoads:["6492848","18975695"],
 originalSouthLawn:"1667475", observedPavementSide:"north", southernSide:"curb-and-grass",
 stations:[
  "1408386932_649012196_23_1691911527",
  "1408388495_649012387_23_1691911531",
  "1408390075_649012218_23_1691911493",
 ],
} as const;
const tag="sadovoe.connector15231247.",up:XYZ=[0,1,0];
const M=(a:readonly number[]):XZ=>[a[0]!/1000,a[1]!/1000];
const xyz=(a:XZ,y:number):XYZ=>[a[0],y,a[1]];
const blend=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
type Region=typeof data.road;
const levels={road:.025,walk:.086,verge:.004};
const axis:XZ=[-229.60,-155.97],line:XZ=[33.01,-2.22],length=Math.hypot(...line);
const tangent:XZ=[line[0]/length,line[1]/length],normal:XZ=[-line[1]/length,line[0]/length];
function walkGrade([x,z]:XZ){
 // The observed left walk lips up at the road but runs flush into grass.
 // Drop the rise across its real width and down to the road at both ends.
 const dx=x-axis[0],dz=z-axis[1],u=dx*tangent[0]+dz*tangent[1],v=dx*normal[0]+dz*normal[1];
 const end=data.profile.length-1,at=data.profile.findIndex(p=>p[0]!>=u);
 const b=Math.min(end,Math.max(1,at<0?end:at)),a=b-1;
 const P=data.profile[a]!,Q=data.profile[b]!;
 const f=Math.max(0,Math.min(1,(u-P[0]!)/(Q[0]!-P[0]!)));
 const inner=P[1]!+(Q[1]!-P[1]!)*f,w=P[3]!+(Q[3]!-P[3]!)*f;
 const outer=Math.max(0,Math.min(1,(v-inner)/w));
 const ends=Math.max(0,Math.min(1,(u-data.profile[0]![0]!)/1.31,(data.profile[end]![0]!-u)/1.29));
 return .014+(.072*(1-outer)+.012*outer)*ends;
}
function surface(s:Survey,key:"road"|"walk"|"verge",mesh:Region){
 const kind=key==="road"?"recoveredConnectorAsphalt":key==="walk"?"northsidePavedConnectorWalk":"southsideUnpavedVerge";
 const ink:Ink=key==="road"?"roadWingTarmac":key==="walk"?"footwayLinkPaving":"roadsideTurf";
 const V=(p:readonly number[]):XYZ=>{const q=M(p);return xyz(q,key==="walk"?walkGrade(q):levels[key]);};
 for(const [a,b,c] of mesh.triangles)s.tri(tag+key,kind,ink,V(a!),V(b!),V(c!),up);
}
function profile(s:Survey,side:"north"|"south",points:readonly (readonly number[])[]){
 for(let i=1;i<points.length;i++){
  const a=M(points[i-1]!),b=M(points[i]!),dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz),sign=side==="north"?1:-1;
  const outer:XZ=[-dz/d*sign,dx/d*sign];
  const w=side==="north"?.13:.112;
  const angleH=side==="north"?.133:.113;
  // Lowered where the edge joins untouched ground near the two real junctions.
  const ha=i===1?.049:angleH,hb=i===points.length-1?.049:angleH;
  const P=(u:number,h:number,n:number):XYZ=>xyz(blend(a,b,u).map((v,j)=>v+outer[j]!*n) as unknown as XZ,h);
  const K=side==="north"?"pale":"stone";
  const blocks=s.lod==="near"?Math.max(1,Math.round(d/1.28)):1;
  for(let k=0;k<blocks;k++){
   const ta=k/blocks,tb=(k+1)/blocks,ya=ha+(hb-ha)*ta,yb=ha+(hb-ha)*tb;
   s.quad(tag+side+"CurbCap","dressedStreetKerbTop",K,P(ta,ya,0),P(tb,yb,0),P(tb,yb,w),P(ta,ya,w),up);
   s.quad(tag+side+"CurbFace","dressedStreetKerbFace","seamConcrete",P(ta,.024,0),P(tb,.024,0),P(tb,yb,0),P(ta,ya,0),[-outer[0],0,-outer[1]]);
   if(s.lod==="near"&&k>0){
    // Visible block joints are short parallel grooves, not crosswalk stripes.
    const jj=Math.min(tb,ta+.009/d);
    s.quad(tag+side+"KerbJoint","curbMasonryJoint","seamConcrete",P(ta,ya+.001,.03),P(jj,ya+.001,.03),P(jj,ya+.001,w),P(ta,ya+.001,w),up);
   }
  }
 }
}
const dice=(n:number)=>{const a=Math.sin(n*53.831+.52)*69112.310392;return a-Math.floor(a);};
function dryGrass(s:Survey){
 // Photos show short bunches on the southern apron interrupted by bare
 // patches. Scatter only on its own supported triangles, never across kerbs
 // or archive pedestrian clearance. The source lawn itself is not overdrawn.
 if(s.lod==="far")return 0;
 let n=0;
 for(const [j,T] of data.verge.triangles.entries()){
  const [a,b,c]=T.map(M);if(!a||!b||!c)continue;
  const area=Math.abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))*.5;
  for(let k=0;k<Math.floor(area*(s.lod==="near"?5:2));k++){
   const t=dice(j*97+k),u=dice(j*53+k+9),at=blend(a,blend(b,c,u),Math.sqrt(t));
   const irregularity=.4+.2*Math.sin(at[0]*2.82)+.12*Math.cos(at[1]*2);
   if(dice(j*65+k+94)>irregularity||u<.1||u>.9||t<.08||t>.84)continue;
   const r=.021+dice(j*83+k+199)*.017,h=.055+dice(j*141+k+21)*.106;
   const theta=dice(j*91+k+52)*6.283185,nx=Math.cos(theta),nz=Math.sin(theta);
   s.tri(tag+"dryBlade","shortObservedVergeBlade",dice(j*82+k+6)<.73?"vergeAutumnLeaf":"leaf2",
    [at[0]-nz*r,levels.verge-.002,at[1]+nx*r],[at[0]+nz*r,levels.verge-.002,at[1]-nx*r],
    [at[0]+nx*.04,levels.verge+h,at[1]+nz*.04],[nx,0,nz]);
   n++;
  }
 }
 return n;
}
export function drawSadovoeConnector(s:Survey,tiles:readonly AreaTile[],cell?:string) {
 const empty={sadovoeConnectorNorthWalkM2:0,sadovoeConnectorAsphaltM2:0,sadovoeConnectorSouthVergeM2:0,sadovoeConnectorCurbM:0,sadovoeConnectorGrassBlades:0};
 if(cell!==undefined&&cell!==sadovoeConnectorCell)return empty;
 const tile=tiles.find(t=>t.available&&t.key===data.sourceTile);
 if(!tile?.streets.some(v=>v.id===data.sourceRoad&&v.kind==="road"&&v.cls==="8")||
   !tile.streets.some(v=>v.id===sadovoeConnectorEvidence.originalSouthLawn&&v.kind==="green"))return empty;
 surface(s,"road",data.road);surface(s,"walk",data.walk);surface(s,"verge",data.verge);
 profile(s,"north",data.north);profile(s,"south",data.south);
 return {sadovoeConnectorNorthWalkM2:data.walk.areaM2,sadovoeConnectorAsphaltM2:data.road.areaM2,sadovoeConnectorSouthVergeM2:data.verge.areaM2,
  sadovoeConnectorCurbM:data.northCurbM+data.southCurbM,sadovoeConnectorGrassBlades:dryGrass(s)};
}
