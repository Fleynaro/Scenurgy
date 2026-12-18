import {observedCard,Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";

type Point=readonly number[];
type Box=readonly [number,number,number,number];
export type IndustrialSource={
 readonly id:string;
 readonly parts:readonly {
  readonly heightM:number;
  readonly fragments:readonly {readonly tile:string;readonly index:number;readonly vectorSha256:string;
   readonly polygons:readonly {readonly ring:readonly Point[];readonly top:readonly (readonly number[])[]}[];
   readonly walls:readonly (readonly Point[])[];}[];
 }[];
};
type WindowBand=readonly [from:number,to:number,bottom:number,top:number,ink:Ink];
export type Elevation={
 readonly view:XZ; readonly face:Ink; readonly roof:Ink; readonly returnTone:Ink; readonly pier:Ink;
 readonly seamAt:readonly number[]; readonly openings:readonly WindowBand[];
 readonly evidence:string; readonly label:string;
};
/** Source coordinates are global WGS84 ENU projected metres. Use an object-local
 * origin only for the isolated gallery card, never for placed world faces. */
export function industrialBuilder(src:IndustrialSource,style:Elevation){
 const points=src.parts.flatMap(p=>p.fragments.flatMap(f=>f.polygons.flatMap(g=>g.ring)));
 const E=points.map(p=>p[0]!),N=points.map(p=>p[1]!);
 const ext:Box=[Math.min(...E),Math.min(...N),Math.max(...E),Math.max(...N)];
 const origin:XZ=[(ext[0]+ext[2])/2,(ext[1]+ext[3])/2];
 const ownerCell="x"+Math.floor(origin[0]/96)+"-z"+Math.floor(origin[1]/96);
 const cellBounds:Readonly<Record<string,Box>>=Object.freeze({
  [ownerCell]:[ext[0]-.0002,ext[1]-.0002,ext[2]+.0002,ext[3]+.0002],
 });
 const named="kondratovo.vodoprovodnaya-industrial."+src.id;
 const shape=(s:Survey,local:boolean,detailed:boolean)=>{
  let verifiedFronts=0,claddingPatches=0;
  const at=(p:Point,y:number):XYZ=>[p[0]!-(local?origin[0]:0),y,p[1]!-(local?origin[1]:0)];
  for(const [j,g] of src.parts.entries())for(const [i,f] of g.fragments.entries()){
   const h=g.heightM,part=named+"."+j+"."+i;
   for(const [p,poly] of f.polygons.entries())for(const [a,b,c] of poly.top)
    s.tri(part+".roof."+p,"sourceRoof",style.roof,at(poly.ring[a!]!,h),at(poly.ring[b!]!,h),at(poly.ring[c!]!,h),[0,1,0]);
   // Select just one actually observed lengthwise wall; hidden returns keep
   // plain existing mass instead of staging openings behind the fence.
   const sides=f.walls.flatMap((w,k)=>w.slice(1).map((b,t)=>{
    const a=w[t]!,dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,l=Math.hypot(dx,dz);
    const u:XZ=[dx/l,dz/l],n:XZ=[-u[1],u[0]],v=(style.view[0]-(a[0]!+b[0]!)/2)*n[0]+(style.view[1]-(a[1]!+b[1]!)/2)*n[1];
    return {a,b,l,u,n,k,t,rating:l<10||v<=2?0:l*v/(Math.hypot(style.view[0]-(a[0]!+b[0]!)/2,style.view[1]-(a[1]!+b[1]!)/2)||1)};
   })).filter(e=>e.l>.0001);
   const score=Math.max(...sides.map(e=>e.rating),0);
   let painted=false;
   for(const {a,b,l,u,n,k,t,rating} of sides){
    const from=at(a,0),face=part+".w"+k+"."+t,normal:XYZ=[n[0],0,n[1]];
    const selected=!painted&&score>0&&rating===score;
    if(selected){painted=true;verifiedFronts++;}
    if(!detailed||s.lod==="far"||!selected){
     s.quad(face,"sourceWall",selected?style.face:style.returnTone,from,at(b,0),at(b,h),at(a,h),normal);
     continue;
    }
    const p=(u0:number,y:number,d=0):XYZ=>[from[0]+l*u[0]*u0-n[0]*d,y,from[2]+l*u[1]*u0-n[1]*d];
    const rect=(tag:string,ink:Ink,x0:number,x1:number,y0:number,y1:number,d=0)=>{
     if(x1-x0>1e-6&&y1-y0>1e-5)s.quad(face+"."+tag,tag,ink,p(x0,y0,d),p(x1,y0,d),p(x1,y1,d),p(x0,y1,d),normal);
    };
    const dado=.26,cap=h-.16;
    rect("concretePlinth","seamConcrete",0,1,0,dado);
    rect("eavesFascia",style.roof,0,1,cap,h);
    // Closed layout: supply distinct opening bays and narrow panel joints.
    // Inward recesses never move the surveyed wall boundary or top vertices.
    const grooves=s.lod==="near"?style.seamAt.map(x=>[x-.025/l,x+.025/l] as const):[];
    const knots=[...new Set([0,1,...grooves.flat(),...style.openings.flatMap(w=>[w[0],w[1]])])].sort((a,b)=>a-b);
    for(let k=1;k<knots.length;k++){
     const x0=knots[k-1]!,x1=knots[k]!,cx=(x0+x1)/2;
     const hole=style.openings.find(w=>cx>w[0]&&cx<w[1]);
     const joint=grooves.some(w=>cx>w[0]&&cx<w[1]);
     if(!hole){
      rect(joint?"panelJoint":"fieldCladding",joint?style.pier:style.face,x0,x1,dado,cap);
      continue;
     }
     const [, ,bottom,top,ink]=hole,yl=Math.max(dado,bottom),yh=Math.min(cap,top);
     if(yl>=yh){rect("fieldCladding",style.face,x0,x1,dado,cap);continue;}
     rect("fieldCladding",style.face,x0,x1,dado,yl);
     rect("fieldCladding",style.face,x0,x1,yh,cap);
     rect("recessedIndustrialBay",ink,x0,x1,yl,yh,.07);
     if(s.lod==="near"){
      rect("darkHeader",style.pier,x0,x1,yh-.065,yh,.045);
      // Ribbon boxing is recessed; no exterior approach or operational door
      // is claimed by this 25/26 material/shape witness.
      s.quad(face+".baySill","baySill",style.pier,p(x0,yl),p(x1,yl),p(x1,yl,.07),p(x0,yl,.07),[0,1,0]);
     }
     claddingPatches++;
    }
   }
  }
  return {sourceGroup:src.id,verifiedFronts,claddingPatches,archiveEntrances:0,evidence:style.evidence};
 };
 const place=(s:Survey,cell?:string,detailed=true)=>{
  if(cell!==undefined&&cell!==ownerCell)return;
  return shape(s,false,detailed);
 };
 const card=observedCard("perm-kondratovo-vodoprovodnaya-ind-"+src.id,style.label,"Пермь / Кондратово / Водопроводная",
  "Архивный корпус с частично наблюдаемым фасадом. Невидимые стены и проходы не восстановлены.",lod=>{const s=new Survey(lod);return s.model(shape(s,true,true));});
 return {src,ext,ownerCell,cellBounds,card,place} as const;
}