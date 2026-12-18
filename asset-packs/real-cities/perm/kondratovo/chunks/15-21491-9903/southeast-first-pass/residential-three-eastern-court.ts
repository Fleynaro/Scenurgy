import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {windows,type FrontWall} from "../../../construction/observed-frontage";

export const threeEasternCourtEvidence={
 owner:"105861557",frame:"perm-kondratovo-enu-v1",wallPage:"15/21491/9903",wallIndex:1087,
 stableLookupStations:["1408452520_649042095_23_1691909461","1408453552_649041904_23_1691909483","1408453933_649039681_23_1691909490"],
 addedViewStations:["1408453880_649040131_23_1691909488","1408453736_649041309_23_1691909485","1408454059_649038615_23_1691909494","1408453999_649039143_23_1691909492"],
 sourceWalls:[85,86,87,88,89,90,91,92,93,94,95,96,97],
 portalAnchors:[{id:"2245072",edge:86,u:1.581},{id:"2245071",edge:90,u:6.376},{id:"2245070",edge:95,u:1.298}],
 balconyWalls:[88,92],
} as const;
const floorY=[2.19,4.92,7.66,10.43,13.13] as const;
const jointY=[3.56,6.30,9.04,11.78] as const;
const face:Readonly<Partial<Record<number,readonly number[]>>>={
 85:[1.44,4.17,7.03,8.75],86:[3.60,6.34],88:[2.06],90:[1.71,4.09,8.64,11.03],
 92:[2.08],94:[1.52,4.74,7.65],95:[4.12],96:[],
};
const reviewed=new Set<number>(threeEasternCourtEvidence.sourceWalls);
/** Explicit apartment locations for the west-facing side of the eastern
 * wing. The silhouettes are based on independently inspected crops and are
 * rechecked with wider pano views; the archive opening pins stay separate. */
export function drawThreeEasternCourtWall(w:FrontWall):boolean{
 if(!reviewed.has(w.edge))return false;
 const L=w.length,key="matchedEastCourt.",witness=threeEasternCourtEvidence.portalAnchors.find(s=>s.edge===w.edge);
 w.wall(key+"redPrecast","witnessedTerracottaWallField","kondratovoThreeCourtTerracotta",0,L,.47,14.95,.021);
 w.wall(key+"darkBase","witnessedPaintedFoundation","kondratovoThreeCourtDarkPlinth",0,L,.039,.488,.029);
 w.wall(key+"lowerCourse","witnessedDarkRedSkirt","kondratovoThreeCourtTerracotta",0,L,.50,.92,.038);
 if(w.lod!=="far"){
  for(const [j,y] of jointY.entries()){
   w.wall(key+"bedJoint"+j,"lightPrecastCourseJoint","panelConcrete",.005,L-.005,y,y+.029,.025);
  }
  for(const [k,u] of (face[w.edge]??[]).entries()){
   const x=u+(k%2===0?.997:.897);
   if(x<L-.28)w.wall(key+"verticalJoint"+k,"lightPrecastHeadJoint","panelConcrete",x-.014,x+.014,.94,14.95,.025);
  }
 }
 if(witness){
  const u=witness.u;
  // The actual white canopy/slotted column remains in the separately
  // integrated approach preview. The entrance at the source wall is shared
  // intentionally, never a second canopy or a new walking access.
  w.wall(key+"entryBacking."+witness.id,"witnessedWarmPortalInfilling","chalk",u-.88,u+.88,.141,2.60,.045);
  w.wall(key+"entryLeaf."+witness.id+".mappedEntrance","mappedCourtEntryLeaf","baseGray",u-.56,u+.56,.147,2.165,.079);
  if(w.lod!=="far")w.wall(key+"entrySeam","closedGreyDoorSeam","shopCharcoal",u-.011,u+.011,.18,2.155,.083);
  if(w.edge===90)for(const [i,y] of [4.20,6.86,9.59,12.35].entries())
   windows(w,key+"shortStairLights."+i,u-.92,u+.92,y-.295,y+.295,3,"glass2","blankDrum");
 }
 const balcony=w.edge===88||w.edge===92;
 if(balcony){
  const u=face[w.edge]![0]!;
  // The stacked lowest balcony begins above the ground apartment window.
  // Pairs of visible metal guard bars are distinct from the glass mullions.
  windows(w,key+"belowLoggia",u-.91,u+.91,1.43,2.70,2,"glass2","frame");
  if(w.lod==="near"){
   for(let j=0;j<7;j++){
    const x=u-.84+j*.28;
    w.wall(key+"historicScreen."+j,"groundWindowExteriorGuard","shopCharcoal",x-.009,x+.009,1.47,2.671,.095);
   }
   for(const y of [1.73,2.18,2.57])
    w.wall(key+"historicScreenTie."+y,"groundWindowExteriorGuard","shopCharcoal",u-.9,u+.9,y,y+.019,.096);
  }
  if(w.lod==="far")for(const [j,y] of floorY.slice(1).entries()){
   w.wall(key+"flatLoggiaApron"+j,"observedEastCourtLoggiaApron","chalk",.14,L-.14,y-1.11,y-.46,.075);
   w.wall(key+"flatLoggiaLight"+j,"observedEastCourtLoggiaGlass","glass3",.16,L-.16,y-.46,y+.74,.078);
   w.wall(key+"flatLoggiaCrown"+j,"observedEastCourtLoggiaDrip","sill",.14,L-.14,y+.74,y+.86,.080);
  }
 }else{
  for(const [j,y] of floorY.entries())for(const [k,x] of (face[w.edge]??[]).entries()){
   if(j===0&&witness&&Math.abs(witness.u-x)<1.9)continue;
   const width=k%3===2?1.17:1.41;
   windows(w,key+"pairedRoom."+j+"."+k,x-width*.5,x+width*.5,y-.64,y+.64,2,
    (j+k+w.edge)%4===1?"skyGlass":"glass3",(j+k)%5===0?"blankDrum":"frame");
  }
 }
 return true;
}
type Curve=(u:number,y:number,n:number)=>XYZ;
function gallery(d:Survey,world:Curve,normal:XYZ,w:number,edge:number){
 const a=.12,b=w-.145,c=Math.min(.39,w*.115),base= edge===88?.46:.39;
 for(const [j,y] of floorY.slice(1).entries()){
  const profile:readonly XZ[]=d.lod==="near"?[[a,-.012],[a+.08,base*.42],[a+c,base],[b-c,base],[b-.07,base*.42],[b,-.012]]:
    [[a,-.012],[a+c,base],[b-c,base],[b,-.012]];
  const key="kondratovo.105861557.matchedEastCourtGallery."+edge+"."+j+".";
  const apron:Ink=edge===92&&j===0?"panelConcrete":"chalk",trim:Ink=edge===92&&j===3?"shopWalnut":"frame";
  const sill=y-.466,bottom=y-1.12,top=y+.743,cap=top+.125;
  const P=(u:XZ,height:number,off=0):XYZ=>world(u[0],height,u[1]+off);
  for(let k=1;k<profile.length;k++){
   const a=profile[k-1]!,b=profile[k]!,at=(f:number):XZ=>[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
   const q=(s:string,kind:string,ink:Ink,lo:number,hi:number,offset=0,f=0,t=1)=>
    d.quad(key+s+"."+k,kind,ink,P(at(f),lo,offset),P(at(t),lo,offset),P(at(t),hi,offset),P(at(f),hi,offset),normal);
   q("opaqueApron","observedEastCourtLoggiaApron",apron,bottom,sill);
   q("sash","observedEastCourtLoggiaSash",trim,sill,top);
   q("drip","observedEastCourtLoggiaDrip","sill",top,cap);
   const count=k===Math.ceil((profile.length-1)/2)?d.lod==="near"?6:4:1;
   for(let i=0;i<count;i++){
    const inks:readonly Ink[]=["glass3","skyGlass","glass","glass2","curtain"];
    q("glass."+i,"observedEastCourtLoggiaGlass",inks[(i+j+2*k)%inks.length]!,sill+.060,top-.062,.016,(i+.054)/count,(i+.946)/count);
   }
   d.quad(key+"attachedSoffit."+k,"observedEastCourtBalconySoffit","sill",
    world(a[0],bottom,-.018),P(a,bottom),P(b,bottom),world(b[0],bottom,-.018),[0,-1,0]);
   d.quad(key+"attachedCover."+k,"observedEastCourtBalconyCoping","chalk",
    world(a[0],cap,-.018),P(a,cap),P(b,cap),world(b[0],cap,-.018),[0,1,0]);
  }
 }
}
/** Connected observed exterior relief in the owner's exact world frame.
 * The yellow visible wall trim is a nonfunctional graphic shape, not equipment. */
export function drawThreeEasternCourtRelief(d:Survey,plan:readonly XZ[],origin:XZ){
 const lod=d.lod;
 if(lod==="far")return;
 // This one clockwise original ring does not get reoriented or snapped.
 const owner="kondratovo.105861557.matchedEastCourt.";
 for(const i of threeEasternCourtEvidence.sourceWalls){
  const a=plan[i]!,b=plan[(i+1)%plan.length]!,dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz);
  if(L<.025)continue;
  const u:XZ=[dx/L,dz/L],n:XZ=[-u[1],u[0]],v:XYZ=[n[0],0,n[1]];
  const p:Curve=(d,h,r)=>[a[0]+u[0]*d+n[0]*r-origin[0],h,a[1]+u[1]*d+n[1]*r-origin[1]];
  if(i===88||i===92) gallery(d,p,v,L,i);
  if(i>95)continue; // the rear continuation is not in the camera evidence
  const pY=3.19,y=i===88?3.29:i===92?3.36:pY,sides=lod==="near"?6:4;
  d.rod(owner+"yellowLine."+i,"photoMatchedYellowWallTrim","roadPaintFadedYellow",p(.003,y,.103),p(L-.003,y,.103),.023,.023,sides);
  const c=plan[(i+2)%plan.length]!,nx=c[0]-b[0],nz=c[1]-b[1],l=Math.hypot(nx,nz);
  if(l>.001&&i<95)
   d.rod(owner+"yellowReturn."+i,"connectedWallTrimCorner","roadPaintFadedYellow",
    p(L-.003,y,.103),[b[0]-.103*nz/l-origin[0],i+1===88?3.29:i+1===92?3.36:pY,b[1]+.103*nx/l-origin[1]],.023,.023,sides);
  if(lod==="near"&&L>2)for(let k=.47;k<L-.14;k+=2.27)
   d.rod(owner+"yellowClip."+i+"."+k,"visibleThinWallTrimClip","sill",p(k,y,.008),p(k,y,.107),.018,.018,5);
 }
}
