
import type {Survey,XYZ,XZ} from "../../../../../construction/observed-model";

/** Conservative swing-side rectangle of the red rubber pad, two empty seating benches,
 * bin and single swing bay. Panorama 1408527723_648883983_23_1788415087,
 * ground-ray interpretation 2.2m above a local flat datum, nominal tolerances
 * roughly 0.6–2m. No reference photograph is shipped or used for lighting.
 */
export const eastCourt={
  cell:"x12-z11", source:"1408527723_648883983_23_1788415087",
  pad:[[1177.530,1128.212],[1181.700,1123.287],[1174.456,1117.206],[1170.286,1122.131]],
  swing:[[1175.669,1122.669],[1177.259,1120.500]],
  seating:[[[1160.940,1121.342],[1162.669,1122.939]],[[1157.001,1124.427],[1159.298,1125.692]]],
  bin:[1160.003,1126.772],
} as const;
const anchor="kondratovo.expansion.eastStreetfront.court.";
const frame=(a:XZ,b:XZ)=>{
 const l=Math.hypot(b[0]-a[0],b[1]-a[1]),u:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],n:XZ=[-u[1],u[0]];
 return {l,u,n,at:(x:number,y:number,z=0):XYZ=>[a[0]+u[0]*x+n[0]*z,y,a[1]+u[1]*x+n[1]*z]};
};
export function drawEastCourt(s:Survey,cell?:string):void{
 if((cell!==undefined&&cell!==eastCourt.cell)||s.lod==="far")return;
 // Remain below the surveyed path elevation. Ground quads do not replace the street network.
 const h=.037;
 const [a,b,c,d]=eastCourt.pad.map(([x,z]):XYZ=>[x,h,z]) as [XYZ,XYZ,XYZ,XYZ];
 s.quad(anchor+"pad","playRubber","eastCourtRubber",a,b,c,d,[0,1,0]);
 const swing=frame(...eastCourt.swing), {at,l}=swing,id=anchor+"swing";
 s.rod(id,"courtSwingCrossbeam","zinc",at(-.04,2.38),at(l+.04,2.38),.044,.044,8);
 for(const x of [0,l]){
  for(const z of [-.61,.61])s.rod(id,"courtSwingLeg","zinc",at(x,.04,z),at(x,2.37),.038,.033,6);
 }
 for(const x of [l*.5-.24,l*.5+.24])
  s.rod(id,"courtSwingHanger","black",at(x,.52),at(x,2.33),.010,.010,5);
 s.box(id,"courtSwingSeat","black",at(l*.5,.515),swing.u,swing.n,.55,.050,.23);

 for(const [i,[q,r]] of eastCourt.seating.entries()){
  const b=frame(q,r),id=anchor+"bench"+i;
  for(const x of [.16,b.l-.16]){
   s.rod(id,"benchLeg","black",b.at(x,.025,-.18),b.at(x,.47,-.18),.025,.025,6);
   s.rod(id,"benchBack","black",b.at(x,.025,.17),b.at(x,.89,.23),.024,.024,6);
   s.rod(id,"benchCrossRail","black",b.at(x,.43,-.21),b.at(x,.43,.20),.021,.021,6);
  }
  for(const z of [-.17,-.06,.05,.16])
   s.box(id,"benchWoodSlat","creamSlat",b.at(b.l*.5,.467,z),b.u,b.n,b.l,.033,.08);
  for(const y of [.64,.77,.88])
   s.box(id,"benchBackSlat","creamSlat",b.at(b.l*.5,y,.215),b.u,b.n,b.l,.088,.030);
 }
 const [bx,bz]=eastCourt.bin;
 s.rod(anchor+"bin","courtyardLitterBin","shopCharcoal",[bx,.02,bz],[bx,.68,bz],.168,.199,10);
 s.rod(anchor+"binRim","courtyardLitterBinRim","zinc",[bx,.66,bz],[bx,.69,bz],.205,.205,10);
 s.rod(anchor+"binTop","courtyardLitterBasket","black",[bx,.691,bz],[bx,.698,bz],.157,.157,10);
}
