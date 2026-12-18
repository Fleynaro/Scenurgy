import type {Survey,XYZ,XZ,Ink} from "../../../../../../construction/observed-model";
import {roadSign} from "../../../../../../signs/public-street-signs";
import type {AreaTile} from "../../../../area/types";
import data from "./krasavinsky-approach.json";

const name="sc.krasavinsky.approach";
export const krasavinskyApproachCells=["x0-z-2","x1-z-2"] as const;
export const krasavinskyCrossingAxis="4946912";
const detailCell="x1-z-2";
type Cell=typeof krasavinskyApproachCells[number];
type Ribbon={v:number[][];ix:number[]};
export const krasavinskyApproachEvidence={
 group:data.group,tile:data.tile,axis:krasavinskyCrossingAxis,street:data.street,
 walkIds:[data.northWalk,data.southWalk,data.crossWalk],
 stations:data.stations,
 note:"Four public views establish the overall pavement, zebra position and crossing furniture. Model the apron, not parked vehicles. The archived paths and crossing axis remain unchanged.",
} as const;

const owner=(x:number,z:number)=>"x"+Math.floor(x/96)+"-z"+Math.floor(z/96);
function ribbon(s:Survey,key:string,role:string,ink:Ink,path:Ribbon,y:(x:number,z:number)=>number){
 const at=(index:number):XYZ=>{const [e,n]=path.v[index]!,x=e!/1000,z=n!/1000;return [x,y(x,z),z];};
 for(let i=0;i<path.ix.length;i+=3)s.tri(name+"."+key,role,ink,at(path.ix[i]!),at(path.ix[i+1]!),at(path.ix[i+2]!),[0,1,0]);
}
function drawGround(s:Survey,id:Cell){
 const q=data.cells[id];
 // These patches are the measured visible apron minus original pavement,
 // mapped turf and the building contours. Seam vertices are reused in both cells.
 ribbon(s,"pavedForecourt","observedShopForecourt","roadWingTarmac",q.asphalt,()=>.025);
 ribbon(s,"northCurbMouth","continuousPublicApproach","roadWingTarmac",q.northWing,()=>.025);
 ribbon(s,"entryApron","observedPublicEntryApproach","footwayLinkPaving",q.entry,
   (_x,z)=>.052+.012*Math.max(0,Math.min(1,(-z-151.0)/3.2)));
}
function curb(s:Survey,index:number,row:number[][],id?:string) {
 for(let i=1;i<row.length;i++){
  const [x,z]=row[i-1]!,[a,b]=row[i]!,dx=a!-x!,dz=b!-z!,m=Math.hypot(dx,dz);
  if(m<.13||id&&owner((x!+a!)*.5,(z!+b!)*.5)!==id)continue;
  const u=[dx/m,dz/m] as const,v=[-u[1],u[0]] as const,step=s.lod==="near"?Math.max(1,Math.round(m/.78)):1;
  for(let j=0;j<step;j++){
   const f=(j+.5)/step,sz=m/step;
   // The public curb sits on the existing verge and leaves the path flares open.
   s.box(name+".curb"+index+"."+i+"."+j,"observedConcreteCurb","seamConcrete",
    [x!+dx*f,.060,z!+dz*f],u,v,sz-(step>1?.012:0),.120,.128);
  }
 }
}
function dome(s:Survey,index:number,x:number,z:number,radius:number,height:number){
 const sides=s.lod==="near"?16:s.lod==="mid"?12:8,rings=s.lod==="near"?4:s.lod==="mid"?3:2,y0=.025;
 const k=name+".bollard"+index;
 const pt=(j:number,t:number):XYZ=>{
  const a=j*2*Math.PI/sides,p=t*Math.PI/(2*rings),w=Math.sin(p)*radius;
  return [x+Math.cos(a)*w,y0+Math.cos(p)*height,z+Math.sin(a)*w];
 };
 const normal=([px,py,pz]:XYZ):XYZ=>[(px-x)/(radius*radius),(py-y0)/(height*height),(pz-z)/(radius*radius)];
 const tt=(ink:Ink,a:XYZ,b:XYZ,c:XYZ)=>s.tri(k,"observedConcreteBollard",ink,a,b,c,[a[0]+b[0]+c[0]-3*x,a[1]+b[1]+c[1]-3*y0,a[2]+b[2]+c[2]-3*z],[normal(a),normal(b),normal(c)]);
 for(let j=0;j<sides;j++){
  tt("roadPaintBrightYellow",pt(0,0),pt(j,1),pt(j+1,1));
  for(let t=1;t<rings;t++){
   const lo=pt(j,t+1),ln=pt(j+1,t+1),hi=pt(j,t),hn=pt(j+1,t),ink=t===rings-1?"roadPaintFadedYellow":"roadPaintBrightYellow";
   tt(ink,hi,lo,ln);tt(ink,hi,ln,hn);
  }
 }
}
/** Load a single owner per game cell. The public survey layer suppresses the
 * schematic axis by ID when it adopts these observed stripes; line data stay
 * intact for the Map mode. Do not copy this across the source cell seam. */
export function drawKrasavinskyApproach(s:Survey,tiles:readonly AreaTile[],onlyCell?:string){
 const t=tiles.find(q=>q.key===data.tile&&q.available);
 if(!t?.streets.some(q=>q.id===data.street))return;
 for(const id of krasavinskyApproachCells)if(!onlyCell||id===onlyCell)drawGround(s,id);
 data.curbs.forEach((p,i)=>curb(s,i,p,onlyCell));
 if(onlyCell&&onlyCell!==detailCell||!t.streets.some(q=>q.id===krasavinskyCrossingAxis&&q.kind==="crossing"))return;
 for(const [i,p] of data.bands.entries())ribbon(s,"zebra."+i,"observedPublicZebra",i===0||i===8?"roadPaintFadedWhite":"roadPaintHistoricWhite",p,()=>.044);
 data.bollards.forEach(([x,z,r,h],i)=>dome(s,i,x!,z!,r!,h!));
 data.crossSigns.forEach(([x,z,az,h],i)=>{
  s.box(name+".sign"+i+".foot","streetSignFooting","seamConcrete",[x!,0,z!],[1,0],[0,1],.17,.071,.17);
  roadSign(s,name+".sign"+i,"crossing",x!,z!,az!,true,h!);
 });
}
