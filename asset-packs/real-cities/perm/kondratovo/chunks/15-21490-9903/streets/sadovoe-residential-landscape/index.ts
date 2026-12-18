import type {AreaTile,CM,Shape} from "../../../../area/types";
import type {Survey,XYZ,XZ} from "../../../../../../construction/observed-model";
import {multiStemDeciduous,type MultiStemShape} from "../../../../../../construction/multi-stem-deciduous";

/** Three short public landscape pieces of one documented approach, not a random yard
 * generator. Cell labels are gameplay owners, not geographic polygon or road identities. */
export const sadovoeResidentialLandscape={
 tile:"15/21490/9903", road:"18975695", westCell:"x-3-z-2", eastCell:"x-2-z-2",
 westLawn:"3836559", retainedLawn:"3836557", northLawn:"3873461",
 references:[
  "1408389914_649015138_23_1691911500","1408389980_649013880_23_1691911497",
  "1408390075_649012218_23_1691911493","1408390141_649011051_23_1691911490",
  "1408390231_649009378_23_1691911483",
 ],
} as const;
export const sadovoeResidentialLandscapeCells=[sadovoeResidentialLandscape.westCell,sadovoeResidentialLandscape.eastCell] as const;
export const westPlanting:readonly MultiStemShape[]=[
 {at:[-199.24,-176.76],spread:[1.64,1.81],height:6.42,crownBase:1.04,stems:3,phase:2.16,seed:157,drift:[-.21,.10]},
 {at:[-199.46,-180.18],spread:[.93,.89],height:3.72,crownBase:.90,stems:2,phase:1.51,seed:379,drift:[.08,-.13]},
];
export const courtSidePlanting:readonly MultiStemShape[]=[
 {at:[-190.28,-128.54],spread:[1.04,1.24],height:4.84,crownBase:1.19,stems:2,phase:2.65,seed:625,drift:[.14,.11]},
 {at:[-189.86,-124.18],spread:[1.22,1.45],height:4.43,crownBase:1.03,stems:2,phase:.79,seed:858,drift:[.16,-.19]},
];

/** Corners fitted from the same wall in opposite street views; the far slope is reconstructed
 * only inside the observed green plot. These are visible relative elevations, not a DEM. */
const outer:readonly XYZ[]=[
 [-185.80,.60,-137.34],[-187.53,.76,-150.48],[-180.27,.55,-152.05],
 [-173.88,.006,-150.73],[-168.97,.006,-146.48],[-173.39,.006,-139.17],[-181.95,.006,-136.08],
];
const shoulder:readonly XYZ[]=[
 [-182.71,.89,-139.11],[-183.04,1.27,-147.55],[-178.82,1.36,-149.10],
 [-174.11,1.01,-148.31],[-171.86,.75,-145.48],[-175.11,.88,-141.65],[-180.09,1.02,-138.41],
];
const summit:XYZ=[-177.61,1.58,-143.99];
const blend=(a:XYZ,b:XYZ,u:number):XYZ=>[(1-u)*a[0]+u*b[0],(1-u)*a[1]+u*b[1],(1-u)*a[2]+u*b[2]];
const baseAt=(a:XYZ,d=0):XYZ=>[a[0],.006+d,a[2]];
function inside(p:XZ,rings:readonly (readonly CM[])[]){
 let hit=false;const [px,pz]=p;
 for(const ring of rings)for(let i=0;i<ring.length;i++){
  const [a,b]=[ring[i]!,ring[(i+1)%ring.length]!];
  const ax=a[0]/100,bx=b[0]/100,az=a[1]/100,bz=b[1]/100;
  if((az>pz)!==(bz>pz)&&px<ax+(bx-ax)*(pz-az)/(bz-az))hit=!hit;
 }
 return hit;
}
const insideGreen=(p:XZ,polys:readonly Shape[])=>polys.some(v=>inside(p,v.rings));
const plan=(p:XYZ):XZ=>[p[0],p[2]];
const rand=(j:number)=>{const a=Math.sin(j*89.61+.82)*39119.238;return a-Math.floor(a);};
function bankTurfH(px:number,pz:number,a:XYZ,b:XYZ,c:XYZ):number|undefined{
 const ux=b[0]-a[0],uz=b[2]-a[2],vx=c[0]-a[0],vz=c[2]-a[2],x=px-a[0],z=pz-a[2];
 const den=ux*vz-uz*vx;
 if(Math.abs(den)<1e-8)return;
 const u=(x*vz-z*vx)/den,v=(ux*z-uz*x)/den,w=1-u-v;
 if(Math.min(u,v,w)<.012)return;
 return w*a[1]+u*b[1]+v*c[1];
}

/** Terra profile as a small hill with a supported edge and a continuous low slope on the other
 * sides. Smooth normals rise with the measured silhouette; no fake dark strip painted onto a
 * flat surface, collider change or grass reaching into a drive. */
function drawBank(s:Survey,polys:readonly Shape[]){
 if(![...outer,...shoulder,summit].every(p=>insideGreen(plan(p),polys)))return 0;
 const pts=[...outer,...shoulder,summit],N=outer.length,up:XYZ=[0,1,0];
 const tris=outer.flatMap((_,i)=>{const j=(i+1)%N;return [[i,j,i+N],[j,j+N,i+N],[i+N,j+N,2*N]];});
 const sums=pts.map(()=>[0,0,0]);
 const add=([i,j,k]:number[])=>{
  const [p,q,r]=[pts[i!]!,pts[j!]!,pts[k!]!];
  const u=[q[0]-p[0],q[1]-p[1],q[2]-p[2]],v=[r[0]-p[0],r[1]-p[1],r[2]-p[2]];
  const n=[u[1]!*v[2]!-u[2]!*v[1]!,u[2]!*v[0]!-u[0]!*v[2]!,u[0]!*v[1]!-u[1]!*v[0]!];
  const direction=n[1]!<0?-1:1;
  for(const a of [i!,j!,k!])for(let x=0;x<3;x++)sums[a]![x]=sums[a]![x]!+n[x]!*direction;
 };
 for(const pair of tris)add(pair);
 for(const [a,b,c] of tris){
  const norm=(k:number)=>sums[k]! as unknown as XYZ;
  s.tri("sadovoe.residential.bank.turf","observedGrassySlope","roadsideTurf",
   pts[a!]!,pts[b!]!,pts[c!]!,up,[norm(a!),norm(b!),norm(c!)]);
 }
 // Clipped tufts along the visible bank break up the bare-color surface. They follow
 // the analytic grade of the same triangles (no second floor, deep foliage, or surface
 // extension around the curb). The sparse distinct grass patches are a visual fit.
 if(s.lod!=="far"){
  const step=s.lod==="near"?.44:.81;
  for(let ix=Math.ceil(-188/step);ix*step< -168.6;ix++)for(let iz=Math.ceil(-153/step);iz*step< -136.0;iz++){
   const j=31*ix+109*iz; if(rand(j+919)<.51)continue;
   const x=(ix+rand(j+240))*step,z=(iz+rand(j-241))*step;
   const y=tris.map(([a,b,c])=>bankTurfH(x,z,pts[a!]!,pts[b!]!,pts[c!]!)).find(h=>h!==undefined);
   if(y===undefined||y<.07)continue;
   const theta=rand(j+603)*6.283,nx=Math.cos(theta),nz=Math.sin(theta),r=.012+rand(j+122)*.018;
   const h=.058+rand(j+784)*.113,lean=.017+rand(j+932)*.039;
   s.tri("sadovoe.residential.bank.blades","observedGrassBlade",rand(j+686)>.62?"vergeAutumnLeaf":"leaf2",
    [x+nz*r,y-.005,z-nx*r],[x-nz*r,y-.005,z+nx*r],[x+nx*lean,y+h,z+nz*lean],[nx,0,nz]);
  }
 }
 // Only two observed retaining faces are built. Both join the turf and its ground, without
 // placing a complete wall around the bank or closing the walking route alongside it.
 for(let i=0;i<2;i++){
  const A=outer[i]!,B=outer[i+1]!,dx=B[0]-A[0],dz=B[2]-A[2],d=Math.hypot(dx,dz);
  const out:XYZ=[dz/d,0,-dx/d];
  const sections=s.lod==="far"?1:Math.round(d/1.82);
  for(let k=0;k<sections;k++){
   const L=blend(A,B,k/sections),R=blend(A,B,(k+1)/sections);
   s.quad("sadovoe.residential.bank.stone"+i+"."+k,"retainingStone","panelConcrete",baseAt(L),baseAt(R),R,L,out);
   if(s.lod==="far")continue;
   const f=(a:XYZ,y:number):XYZ=>[a[0]+out[0]*.002,y,a[2]+out[2]*.002];
   // Inset at true block stations; shallow course relief, not a freestanding dark overlay.
   const lip=Math.min(.09,L[1]*.14,R[1]*.14);
   s.quad("sadovoe.residential.bank.stoneLip"+i+"."+k,"retainingStoneCap","sill",f(L,L[1]-lip),f(R,R[1]-lip),R,L,out);
   if(k>0){
    const L1=blend(L,R,Math.min(.018/d*sections,.02));
    s.quad("sadovoe.residential.bank.joint"+i+"."+k,"retainingStoneJoint","seamConcrete",f(L,.021),f(L1,.021),f(L1,L1[1]-lip),f(L,L[1]-lip),out);
   }
  }
 }
 return tris.length;
}
const southPatch:readonly XZ[]=[[-201.2,-183.8],[-197.8,-183.05],[-196.95,-179.34],[-197.32,-175.37],[-200.14,-174.64],[-201.72,-177.20]];
function southGrass(s:Survey){
 // Denser blades in two observed unpaved patches, with the old photographed dry gaps
 // left open. No horizontal turf overlay to cast a dark rectangle on the source plane.
 if(s.lod==="far")return 0;
 const sourceRings=[southPatch.map(([x,z])=>[x*100,z*100] as CM)],step=s.lod==="near"?.36:.68;
 let count=0;
 for(let iz=-Math.floor(184/step);iz<=-Math.floor(174/step);iz++)for(let ix=-Math.floor(202/step);ix<=-Math.floor(196/step);ix++){
  const j=31*ix+109*iz,x=(ix+rand(j))*step,z=(iz+rand(j+367))*step;
  if(!inside([x,z],sourceRings)||rand(j+81)>(z< -179?.69:.36))continue;
  const h=.08+.21*rand(j+121),a=rand(j+143)*6.28318,n:XYZ=[Math.cos(a),0,Math.sin(a)],r=.018+rand(j+180)*.014;
  const mark="sadovoe.residential.west.turfBlades";
  s.tri(mark,"observedGrassBlade",rand(j+481)>.6?"vergeAutumnLeaf":"roadsideTurf",[x-n[2]*r,.006,z+n[0]*r],
   [x+n[2]*r,.006,z-n[0]*r],[x+n[0]*.046,.006+h,z+n[2]*.046],n);
  count++;
 }
 return count;
}
/** Identical provenance and optics in aggregated preview and in both clipped gameplay cells.
 * Only native green receipts are required in east: clipping can omit the road centerline. */
export function drawSadovoeResidentialLandscape(s:Survey,tiles:readonly AreaTile[],cell?:string){
 let westCrowns=0,courtCrowns=0,bankFaces=0,grassBlades=0;
 const data=sadovoeResidentialLandscape,t=tiles.find(q=>q.available&&q.key===data.tile);
 const facts=()=>({sadovoeResidentialWestTrees:westCrowns,sadovoeResidentialCourtTrees:courtCrowns,
  sadovoeResidentialBankFaces:bankFaces,sadovoeResidentialGrassBlades:grassBlades});
 if(!t)return facts();
 const greens=(id:string)=>t.streets.filter(a=>a.kind==="green"&&a.id===id).flatMap(a=>a.polys??[]);
 const isWest=cell===undefined||cell===data.westCell,isEast=cell===undefined||cell===data.eastCell;
 if(isWest&&greens(data.westLawn).length&&t.streets.some(x=>x.kind==="road"&&x.id===data.road)){
  for(const [i,p] of westPlanting.entries()){multiStemDeciduous(s,"sadovoe.residential.west.tree"+i,p);westCrowns++;}
  grassBlades=southGrass(s);
 }
 if(isEast){
  bankFaces=drawBank(s,greens(data.retainedLawn));
  const court=greens(data.northLawn);
  for(const [i,p] of courtSidePlanting.entries()){
   if(!insideGreen(p.at,court))continue;
   multiStemDeciduous(s,"sadovoe.residential.court.tree"+i,p);courtCrowns++;
  }
 }
 return facts();
}
