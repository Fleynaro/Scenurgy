import {Survey,type XYZ,type XZ,type Ink} from "../../../../../construction/observed-model";
import {roadSign} from "../../../../../signs/public-street-signs";
import {drawSuvorovaFrontage} from "../suvorova-frontage";
import {drawSuvorovaFieldJunction} from "../suvorova-field-junction";
import {drawSuvorovaSouthPublicSidewalk,suvorovaSouthAsphalt} from "../suvorova-south-public-sidewalk";
import geometry from "./surface.generated.json";
import source from "./source.json";

export const suvorovaRetailCrossingEvidence=source, suvorovaRetailCrossingGeometry=geometry;
const front=geometry.asphaltProfiles.front as Readonly<Record<string,number[][][]>>;
const field:Readonly<Record<string,number[][][]>>={...geometry.asphaltProfiles.field,...suvorovaSouthAsphalt};
const ground=geometry.cells as Readonly<Record<string,Partial<Record<"walk"|"lip"|"west"|"shoulder",number[][][]>>>>;
const curbs=geometry.curbs as Readonly<Record<string,number[][][]>>;
const paint=geometry.paint as Readonly<Record<string,Record<string,number[][][]>>>;
export const suvorovaRetailCrossingCells=[...new Set([...Object.keys(front),...Object.keys(field),...Object.keys(ground),...Object.keys(paint),...Object.keys(curbs)])].sort();
const key="suvorova.retailCrossing.9097171",up:XYZ=[0,1,0];
const to=(p:readonly number[]):XZ=>[p[0]!,p[1]!];
const cellAt=(e:number,n:number)=>"x"+Math.floor(e/96)+"-z"+Math.floor(n/96);

/** Forward every existing authored mesh except the two overly wide asphalt
 * layers in cells with a precompiled, narrower portrait of the same axis. */
class SurveyWidthCut extends Survey{
 constructor(private readonly target:Survey){super(target.lod,target.baseFacadeLod,target.wholeDistrictPreview);}
 override tri(id:string,kind:string,ink:Ink,a:XYZ,b:XYZ,c:XYZ,away?:XYZ,cornerNormals?:readonly [XYZ,XYZ,XYZ]){
  const cell=id.slice(id.lastIndexOf(".")+1);
  if((kind==="archivedSuvorovaCarriageway"&&Object.hasOwn(front,cell))||(kind==="archivedSuvorovaAsphalt"&&Object.hasOwn(field,cell)))return;
  this.target.tri(id,kind,ink,a,b,c,away,cornerNormals);
 }
}
function drawCurb(s:Survey,k:number,a:XZ,b:XZ){
 const e=b[0]-a[0],z=b[1]-a[1],l=Math.hypot(e,z),u:XZ=[e/l,z/l],n:XZ=[-u[1],u[0]],tag=key+".eastCurb"+k;
 const at=(d:number,h:number,t:number):XYZ=>[a[0]+u[0]*d+n[0]*t,h,a[1]+u[1]*d+n[1]*t];
 const h=.126+(k%7===2?.007:0);
 s.quad(tag+".face","publicConcreteKerbFace","panelConcrete",at(0,.026,.057),at(l,.026,.057),at(l,h,.057),at(0,h,.057),[n[0],0,n[1]]);
 s.quad(tag+".crown","roughConcreteKerbCrown",k%9===1?"stone":"sill",at(0,h,.057),at(l,h,.057),at(l,h+.013,-.064),at(0,h+.013,-.064),up);
 s.quad(tag+".back","publicConcreteKerbBack","seamConcrete",at(0,.014,-.064),at(l,.014,-.064),at(l,h+.013,-.064),at(0,h+.013,-.064),[-n[0],0,-n[1]]);
}
function drawPost(s:Survey,a:typeof source.posts[number]){
 const id=key+".post."+a.side,{e,n,front,h}=a,ang=front*Math.PI/180,nx=Math.sin(ang),nz=Math.cos(ang);
 s.rod(id,"crossingSignPost","zinc",[e,.019,n],[e,h+.29,n],.034,.029,s.lod==="near"?8:6);
 const face=(angle:number,offset:number,suffix:string)=>{
  // The viewed faces sit back-to-back on one physical post. The standard
  // native sign emits its real painted geometric glyphs, not an image.
  const x=e+nx*offset,z=n+nz*offset;
  roadSign(s,id+"."+suffix+".crossing","crossing",x,z,angle,false,h);
  roadSign(s,id+"."+suffix+".hump","hump-board",x,z,angle,false,h-.75);
 };
 face(front,.024,"north");
 face(front+180,-.024,"south");
}
const groundInks={
 walk:[.056,"footwayLinkPaving","actualEasternPublicSidewalk"],
 lip:[.053,"footwayLinkPaving","photographedEastCrossingLanding"],
 west:[.036,"vergeDirtTread","roughRealShopApproachAtCrossing"],
 shoulder:[.018,"vergeDirtTread","photoFitRoadShoulderOutsideAsphalt"],
} as const satisfies Record<string,readonly [number,Ink,string]>;

export const suvorovaLegacyCrossingAxis="9097171";
export function drawSuvorovaFrontagesWithCrossing(s:Survey,activeGameCell?:string,overview=false){
 const result={roadTriangles:0,walkingTriangles:0,shoulderTriangles:0,paintTriangles:0,curbSections:0,posts:0};
 if(overview){
  drawSuvorovaFrontage(s,activeGameCell,true);drawSuvorovaFieldJunction(s,activeGameCell,true);return result;
 }
 const sourcePainter=new SurveyWidthCut(s);
 drawSuvorovaFrontage(sourcePainter,activeGameCell,false);drawSuvorovaFieldJunction(sourcePainter,activeGameCell,false);
 const add=(rows:readonly number[][][],h:number,suffix:string,role:string,ink:Ink)=>{
  const at=(v:readonly number[]):XYZ=>[v[0]!,h,v[1]!];
  for(const [a,b,c] of rows)if(a&&b&&c)s.tri(key+suffix,role,ink,at(a),at(b),at(c),up);
  return rows.length;
 };
 for(const id of activeGameCell?[activeGameCell]:suvorovaRetailCrossingCells){
  result.roadTriangles+=add(front[id]??[],.025,".front."+id,"surveyedSuvorovaCrossingRoad","roadWingTarmac");
  result.roadTriangles+=add(field[id]??[],.025,".field."+id,"surveyedSuvorovaCrossingRoad","roadWingTarmac");
  for(const kind of ["walk","lip","west","shoulder"] as const){
   const [height,ink,part]=groundInks[kind];
   const count=add(ground[id]?.[kind]??[],height,"."+kind+"."+id,part,ink);
   if(kind==="shoulder")result.shoulderTriangles+=count;else result.walkingTriangles+=count;
  }
  for(const [k,[a,b]] of (curbs[id]??[]).entries())if(a&&b){drawCurb(s,k,to(a),to(b));result.curbSections++;}
  for(const [label,p] of Object.entries(paint[id]??{})){
   const shade=label.startsWith("yellow.")?"roadPaintFadedYellow":"roadPaintFadedWhite";
   result.paintTriangles+=add(p,.045,".paint."+label+"."+id,"observedSuvorovaCrossingMarking",shade);
  }
  for(const site of source.posts)if(cellAt(site.e,site.n)===id){drawPost(s,site);result.posts++;}
 }
 drawSuvorovaSouthPublicSidewalk(s,activeGameCell);
 return result;
}
