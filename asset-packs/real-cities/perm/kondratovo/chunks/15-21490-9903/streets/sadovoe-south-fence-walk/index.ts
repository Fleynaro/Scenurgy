import type {Survey,XYZ,XZ,Ink} from "../../../../../../construction/observed-model";
import {multiStemDeciduous} from "../../../../../../construction/multi-stem-deciduous";
import source from "./source.json";
import geometry from "./walk.generated.json";

type Box=readonly [number,number,number,number];
type Geometry=Readonly<Partial<Record<"walk"|"leaf"|"curb"|"fence",readonly number[][][]>>>;
const cells=geometry.cells as Readonly<Record<string,Geometry>>;
export const sadovoeSouthFenceWalkSource=source, sadovoeSouthFenceWalkGeometry=geometry;
const bounds:Record<string,Box>={};
for(const [id,g] of Object.entries(cells)){
 const p=Object.values(g).flat(2),xs=p.map(t=>t[0]!),zs=p.map(t=>t[1]!);
 bounds[id]=[Math.min(...xs)-.18,Math.min(...zs)-.22,Math.max(...xs)+.18,Math.max(...zs)+.22];
}
export const sadovoeSouthFenceWalkBounds=Object.freeze(bounds);
const key="kondratovo.sadovoe.southFenceWalk944";
const up:XYZ=[0,1,0];
const tint:Record<string,readonly [number,Ink,string]>={
 walk:[.052,"footwayLinkPaving","continuingArchivedPublicWalk"],leaf:[.014,"vergeAutumnLeaf","observedSeasonalLeaves"]
};
const meter=(p:readonly number[]):XZ=>[p[0]!,p[1]!];
const cellAt=(x:number,z:number)=>"x"+Math.floor(x/96)+"-z"+Math.floor(z/96);
function placement(a:XZ,b:XZ){
 const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),u:XZ=[dx/l,dz/l],n:XZ=[-u[1],u[0]];
 return {l,u,n,at:(t:number,h:number,skew=0):XYZ=>[a[0]+u[0]*t+n[0]*skew,h,a[1]+u[1]*t+n[1]*skew]};
}
/** Opaque cast concrete is photographic. Panels and posts remain on the
 * archived exterior line and do not branch toward the school interior. */
function panel(s:Survey,a:XZ,b:XZ,j:number){
 const {l,u,n,at}=placement(a,b),id=key+".fence";
 const ink:Ink=j%7===4?"panelConcrete":"seamConcrete";
 // Three stacked resistance panels with shallow but physical relief.
 for(let k=0;k<3;k++){
  const h=.61;
  s.box(id+".base","opaqueCastFencePanel",ink,at(l*.5,.34+k*.584),u,n,l-.058,h,.147);
  if(s.lod==="near")for(let j0=0;j0<4;j0++){
   const h0=.13+k*.584+(j0+.17)*.143;
   s.box(id+".castRib","horizontalConcreteRelief",j0%3===0?"stone":"panelConcrete",at(l*.5,h0,-.074),u,n,l-.115,.025,.025);
  }
 }
 s.box(id+".pier","castPerimeterPier","panelConcrete",at(.023,.895),u,n,.123,1.79,.188);
 s.box(id+".cap","concretePanelCap","stone",at(l*.5,1.846),u,n,l,.052,.171);
 if(s.lod!=="far"&&j%6===2){
  // Faded coat rather than a copied marking or writing.
  s.box(id+".paintFade","agedUnletteredPaintFade","sill",at(l*(.35+.056*(j%3)),.70+.034*(j%4),-.077),u,n,l*.34,.11,.008);
 }
}
function seat(s:Survey,i:number,rec:typeof source.seating[number]){
 const u:XZ=[.9961,-.088],v:XZ=[.088,.9961],id=key+".restPoint."+i;
 const p=meter(rec.bench),b=meter(rec.bin);
 for(const d of [-1,1]){
  const t=d*(rec.length*.35);
  s.box(id+".benchLeg","castBenchSupport","seamConcrete",[p[0]+t*u[0],.204,p[1]+t*u[1]],u,v,.155,.405,.41);
 }
 for(let j=0;j<(s.lod==="near"?7:5);j++){
  const count=s.lod==="near"?7:5,t=(j-(count-1)*.5)*(.53/count);
  s.box(id+".slat","weatheredBacklessBenchSlat",j%4===0?"warmBand":"shopWalnut",[p[0]+t*v[0],.449,p[1]+t*v[1]],u,v,rec.length,.052,.47/count);
 }
 const sides=s.lod==="near"?15:9;
 const at=(a:number,r:number,y:number):XYZ=>[b[0]+Math.cos(a)*r,y,b[1]+Math.sin(a)*r];
 s.rod(id+".base","binFoot","stone",[b[0],.012,b[1]],[b[0],.057,b[1]],.193,.190,12);
 s.rod(id+".bottom","openBinReceptacleBottom","black",[b[0],.058,b[1]],[b[0],.108,b[1]],.147,.145,12);
 for(let j=0;j<sides;j++){
  const a=2*Math.PI*j/sides,c=2*Math.PI*(j+1)/sides;
  const n:XYZ=[-Math.cos((a+c)*.5),0,-Math.sin((a+c)*.5)];
  s.quad(id+".inside","darkRecessOfPublicBin","black",at(a,.145,.096),at(c,.145,.096),at(c,.145,.602),at(a,.145,.602),n);
  const x:XYZ=at(a,.171,.318),h:XZ=[Math.cos(a),Math.sin(a)],v1:XZ=[-h[1],h[0]];
  s.box(id+".binSlat","woodSlattedPublicBin","shopWalnut",x,h,v1,.038,.549,.95*.34*Math.PI/sides);
  s.rod(id+".rim","openTopBinSteelRim","seamConcrete",at(a,.164,.61),at(c,.164,.61),.012,.011,5);
 }
}
function plant(s:Survey,rec:typeof source.plants[number],i:number){
 const a=meter(rec.at),r=meter(rec.spread),tag=key+".tree"+i;
 if(rec.kind==="forkedMature"){
  multiStemDeciduous(s,tag,{at:a,spread:r,height:rec.height,crownBase:1.75,stems:3,phase:2.73,seed:934,drift:[.17,-.37]});
 }else{
  s.rod(tag+".stem","streetSaplingTrunk","bark",[a[0],.01,a[1]],[a[0]+.114,rec.height,a[1]-.016],.022,.008,6);
  if(s.lod==="near")for(let j=0;j<4;j++){
   const h=.89+.26*j,w=.18+.047*j*Math.cos(j*2.39);
   s.rod(tag+".twig","sparseAutumnSaplingTwig","bark",[a[0]+.043,h,a[1]],[a[0]+w,h+.33,a[1]-.14*Math.sin(j*2.8)],.009,.003,4);
  }
 }
}
export function drawSadovoeSouthFenceWalk(s:Survey,cell?:string,detailed=true){
 let surfaceTriangles=0,fenceSections=0,curbSections=0,seats=0,plants=0;
 for(const id of cell!==undefined?[cell]:Object.keys(cells)){
  const g=cells[id];if(!g)continue;
  for(const kind of ["walk","leaf"] as const){
   const [y,ink,part]=tint[kind]!,at=(p:readonly number[]):XYZ=>[p[0]!,y,p[1]!];
   for(const [a,b,c] of g[kind]??[]){
    if(!a||!b||!c)throw Error("Invalid triangulated Sadovoe sidewalk");
    s.tri(key+"."+kind+"."+id,part,ink,at(a),at(b),at(c),up);surfaceTriangles++;
   }
  }
  if(!detailed)continue;
  for(const [a,b] of g.fence??[]){if(a&&b)panel(s,meter(a),meter(b),fenceSections++);}
  if(s.lod==="far")continue;
  for(const [a,b] of g.curb??[]){
   if(!a||!b)continue;
   const {l,u,n,at}=placement(meter(a),meter(b));
   s.box(key+".curb","lowRetainedFootwayCurb",curbSections%9===1?"panelConcrete":"sill",at(l*.5,.052),u,n,l,.104,.129);
   curbSections++;
  }
  for(const [i,p] of source.seating.entries()){if(cellAt(...meter(p.bench))!==id)continue;seat(s,i,p);seats++;}
  for(const [i,p] of source.plants.entries()){if(cellAt(...meter(p.at))!==id)continue;plant(s,p,i);plants++;}
 }
 return {surfaceTriangles,fenceSections,curbSections,seats,plants,noRoutingChange:true};
}