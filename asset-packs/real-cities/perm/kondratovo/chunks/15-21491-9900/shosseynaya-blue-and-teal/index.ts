import type {Ink,Survey,XYZ,XZ} from "../../../../../construction/observed-model";
import {drawPhotoRoofSlices,projectedRoofCoordinate,evaluatedRoofHeight,type PhotoRoofPlate} from "../shosseynaya-west-timber-lane/index";
import data from "./source.generated.json";

type W=readonly [number,number,number,number,number,number];
const up:XYZ=[0,1,0];
const blue:PhotoRoofPlate={id:"1580109734",row:368,refs:[1758789404,1758789397],a:[675.253,1261.529],b:[681.916,1266.29],profile:[[0,3.10],[.5,5.86],[1,3.10]],roof:"weatheredAnthraciteRoof",wall:"darkBlue",cap:null};
const teal:PhotoRoofPlate={id:"2001222527",row:372,refs:[1758789404,1758789397],a:[659.663,1278.027],b:[667.317,1283.74],profile:[[0,3],[.5,5.51],[1,3]],roof:"weatheredTealRoof",wall:"stone",cap:3};
export const shosseynayaBlueTealEvidence={blue,teal,archive:data};
function p(q:XZ,y:number,o:XZ):XYZ{return [q[0]-o[0],y,q[1]-o[1]];}

function wall(d:Survey,s:PhotoRoofPlate,i:number,o:XZ,w:W,observed:boolean){
 const [,h,x,z,X,Z]=w,a:XZ=[x,z],b:XZ=[X,Z],l=Math.hypot(X-x,Z-z),dx=(X-x)/l,dz=(Z-z)/l,n:XYZ=[dz,0,-dx],k="kondratovo.shosseynaya.blue-teal.b"+s.id+".wall"+i;
 const v=(u:number,y:number,bump=0):XYZ=>[x+dx*u+dz*bump-o[0],y,z+dz*u-dx*bump-o[1]];
 const rect=(tag:string,ink:Ink,a:number,b:number,h:number,H:number,B=0)=>{
  if(b-a>.004&&H-h>.004)d.quad(k+"."+tag,tag,ink,v(a,h,B),v(b,h,B),v(b,H,B),v(a,H,B),n);
 };
 rect("frontageWall",s.wall,0,l,.24,h);
 rect("oldFoundation","seamConcrete",0,l,0,.24);
 rect("timberEaves","agedBrownRibbedMetal",0,l,h-.16,h+.045,.020);
 const alpha=projectedRoofCoordinate(s,a),beta=projectedRoofCoordinate(s,b),cross=(.5-alpha)/(beta-alpha);
 const slices=cross>0&&cross<1?[0,cross,1]:[0,1];
 for(let k0=1;k0<slices.length;k0++){
  const u=slices[k0-1]!,U=slices[k0]!,A=evaluatedRoofHeight(s,alpha+(beta-alpha)*u),B=evaluatedRoofHeight(s,alpha+(beta-alpha)*U);
  d.quad(k+".gable","roofEndTimber",s===blue?"blue":"agedBrownRibbedMetal",v(u*l,h),v(U*l,h),v(U*l,B),v(u*l,A),n);
 }
 if(observed){
  const window=(c:number,half:number)=>{
   const u=l*c-half,U=l*c+half,head=h-.63,base=head-1.11;
   rect("framedAperture","sill",u-.062,U+.062,base-.052,head+.062,.024);
   rect("frontageWindow","smokeGlass",u,U,base,head,.039);
   if(d.lod!=="far")rect("windowMullion","frame",l*c-.02,l*c+.023,base,head,.064);
  };
  window(.32,.43);if(l>7)window(.68,.46);
  if(s===blue&&d.lod==="near"){
   for(let y=.36;y<h-.25;y+=.18)rect("plankCourse","darkBlue",.006,l-.006,y,y+.01,.013);
  }
 }
}
/** The blue main house is photo-observed but not surveyed vertically. Two adjacent
 * 6 m caps stay source geometry, not painted to match a different building. */
export function drawBlueShosseynayaPlan(d:Survey,id:string,plans:readonly number[][],o:XZ){
 if(id!==blue.id)return false;
 const ring=[...data.blueOutline].reverse() as unknown as readonly XZ[];
 for(let i=0;i<ring.length;i++){const a=ring[i]!,b=ring[(i+1)%ring.length]!;wall(d,blue,i,o,[0,3.10,...a,...b],i===0||i===3);}
 drawPhotoRoofSlices(d,blue,plans,o);
 return true;
}
export function drawTealShosseynayaMainRoof(d:Survey,id:string,o:XZ){
 if(id!==teal.id)return false;
 drawPhotoRoofSlices(d,teal,data.tealMainRoof,o);
 for(const q of data.tealOriginalAuxiliaryCaps){
  const xyz=(i:number)=>p([q[i]!,q[i+1]!],3,o);
  d.tri("kondratovo.shosseynaya.blue-teal.uncertain-auxiliary","archiveAuxiliaryRoof","roof",xyz(0),xyz(2),xyz(4),up);
 }
 return true;
}
export function paintTealObservedMainWall(d:Survey,id:string,i:number,a:W,o:XZ){
 if(id!==teal.id||![6,7,12,13,14,15].includes(i))return false;
 wall(d,teal,i,o,a,i===6||i===7);
 return true;
}
