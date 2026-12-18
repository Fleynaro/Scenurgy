import type {Survey, XYZ, XZ} from "../../../../../../construction/observed-model";
import type {AreaTile} from "../../../../area/types";
import data from "./surfaces.generated.json";

export const sadovoeResidentialDriveCell=data.cell;
export const sadovoeResidentialDriveEvidence={
 sourceRoad:data.sourceRoad,sourceTile:data.sourceTile,
 crossWalks:["1705046","10074321","14227597"],
 westSourceLawn:"3836557",
 stations:["1408394317_649012802_23_1759223663","1408394621_649009804_23_1759223672"],
 measuredPole:[-155.57,-137.75], positionUncertaintyM:.93,
 visibleRangeN:[-159.70,-133.34],
} as const;
type Figure=typeof data.asphalt;
type Facts={sadovoeDriveCurbM:number;sadovoeDriveAsphaltM2:number;sadovoeDriveAggregateM2:number;sadovoeDriveWalkM2:number;sadovoeDriveLamps:number};
const up:XYZ=[0,1,0];
const tag="sadovoe.drive10663828.";
const pt=(p:readonly number[],h:number):XYZ=>[p[0]!/1000,h,p[1]!/1000];
const e:XZ=[1,0],n:XZ=[0,1];
function horizontal(s:Survey,key:"asphalt"|"gravel"|"pavement",fig:Figure){
 const foot=key==="pavement";
 for(const [a,b,c] of fig.triangles)s.tri(tag+key,
  foot?"residualStreetWalk":"residualDriveSurface",
  foot?"footwayLinkPaving":key==="gravel"?"roadWearDry":"roadWingTarmac",
  pt(a!,foot?.052:.025),pt(b!,foot?.052:.025),pt(c!,foot?.052:.025),up);
}
function curb(s:Survey){
 // Sloped end planes at the three archived pedestrian openings, never an
 // upright barrier across a desire line. Adjacent strip keeps its own height.
 for(const line of data.curb)for(let i=1;i<line.length;i++){
  const p=line[i-1]!,q=line[i]!,a=pt(p,.025),b=pt(q,.025);
  const h0=i===1?.061:s.lod==="far"?.106:.125;
  const h1=i===line.length-1?.061:s.lod==="far"?.106:.125;
  const u=pt(p,h0),v=pt(q,h1);
  const w=-.123;
  s.quad(tag+"kerbTop","slopedPublicDriveKerb","pale",u,v,[v[0]+w,v[1],v[2]],[u[0]+w,u[1],u[2]],up);
  s.quad(tag+"kerbFace","slopedPublicDriveKerb","seamConcrete",a,b,v,u,[1,0,0]);
 }
}
function lamp(s:Survey){
 const [x,z]=sadovoeResidentialDriveEvidence.measuredPole;
 const sides=s.lod==="near"?8:s.lod==="mid"?7:5;
 const at=(d:number,h:number,n:number):XYZ=>[x+d,h,z+n];
 // Two opposing road images agree on the concrete mast base. Detailed
 // mount orientation and height are visual estimates; no wired access.
 s.rod(tag+"lampMast","observedConcreteLightMast","baseGray",at(0,.026,0),at(.073,8.48,-.02),.112,.059,sides);
 s.rod(tag+"lampShortArm","observedLightNeck","zinc",at(.065,8.46,-.02),at(.335,8.61,-.025),.044,.03,6);
 s.box(tag+"lampHead","observedStreetLightHead","shopCharcoal",at(.387,8.632,-.025),e,n,.226,.137,.157);
 if(s.lod!=="far"){
  s.box(tag+"lampGlass","daylightLampDiffuser","skyGlass",at(.389,8.559,-.025),e,n,.175,.028,.115);
  s.box(tag+"lampBox","publicMastSurfaceHousing","shutterBuff",at(.064,.63,-.12),e,n,.236,.51,.154);
 }
}
/** This is the measured frontage north of the already separate parking apron. */
export function drawSadovoeResidentialDrive(s:Survey,tiles:readonly AreaTile[],cell?:string):Facts{
 const blank={sadovoeDriveCurbM:0,sadovoeDriveAsphaltM2:0,sadovoeDriveAggregateM2:0,sadovoeDriveWalkM2:0,sadovoeDriveLamps:0};
 if(cell!==undefined&&cell!==sadovoeResidentialDriveCell)return blank;
 if(!tiles.some(t=>t.available&&t.key===data.sourceTile&&t.streets.some(v=>v.id===data.sourceRoad&&v.kind==="road"&&v.cls==="8")))return blank;
 horizontal(s,"asphalt",data.asphalt);horizontal(s,"gravel",data.gravel);horizontal(s,"pavement",data.pavement);
 curb(s);lamp(s);
 return {sadovoeDriveCurbM:data.curbM,sadovoeDriveAsphaltM2:data.asphalt.areaM2,sadovoeDriveAggregateM2:data.gravel.areaM2,
  sadovoeDriveWalkM2:data.pavement.areaM2,sadovoeDriveLamps:1};
}
