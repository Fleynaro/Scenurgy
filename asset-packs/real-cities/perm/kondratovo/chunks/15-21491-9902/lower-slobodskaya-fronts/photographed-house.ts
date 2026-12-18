import {observedCard,Survey,type XYZ,type XZ,type Ink} from "../../../../../construction/observed-model";
import type {IndustrialSource} from "../../15-21491-9901/vodoprovodnaya-industrial/industrial-shell";
import {sceneFrame,outside} from "../vodoprovodnaya-brick-front/source-frame";
import {gableProfile} from "../../../construction/gable-roof";
import {hipPlanes,type Plane} from "../../../construction/analytic-observed-roof";

interface Plan {
 readonly label:string;
 readonly main:string;readonly tone:Ink;readonly roof:Ink;readonly eave:number;readonly ridge:number;
 readonly axis:XZ;readonly mode:"crossHip"|"steepGable";readonly witnesses:readonly string[];
 readonly observedFaces:readonly number[];
}
const at=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
const blend=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const dot=(p:XZ,q:Plane)=>q[0]*p[0]+q[1]*p[1]+q[2];
const sub=(a:Plane,b:Plane):Plane=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
function clip(p:readonly XZ[],f:Plane){
 const q:XZ[]=[];
 for(const [j,a] of p.entries()){
  const b=p[(j+1)%p.length]!,x=dot(a,f),y=dot(b,f);
  if(x>=-1e-8)q.push(a);
  if(x*y< -1e-14)q.push(blend(a,b,x/(x-y)));
 }
 return q;
}
/** Four measured-axis slopes clipped to the unchanged archive XY plan.
 * Sources are metre-space polygons, not rectangles inferred from images. */
function hip(s:Survey,key:string,roof:Ink,wall:Ink,eave:number,planes:readonly Plane[]){
 const height=(p:XZ)=>Math.min(...planes.map(q=>dot(p,q)));
 const slope=(f:readonly XZ[])=>{
  for(const g of planes){
   let p=f;for(const h of planes)if(g!==h)p=clip(p,sub(h,g));
   for(let j=2;j<p.length;j++)s.tri(key+".hip", "hippedRoof",roof,at(p[0]!,height(p[0]!)),at(p[j-1]!,height(p[j-1]!)),at(p[j]!,height(p[j]!)),[0,1,0]);
  }
 };
 const close=(id:string,a:XZ,b:XZ,n:XYZ)=>{
  const t=[0,1];for(const g of planes)for(const h of planes){
   const f=sub(g,h),x=dot(a,f),y=dot(b,f);if(x*y< -1e-14)t.push(x/(x-y));
  }
  t.sort((a,b)=>a-b);
  for(let j=1;j<t.length;j++){
   const u=blend(a,b,t[j-1]!),v=blend(a,b,t[j]!);
   s.quad(id,"hippedAtticWall",wall,at(u,eave),at(v,eave),at(v,height(v)),at(u,height(u)),n);
  }
 };
 return {slope,close,height};
}
type IdentifiedSource=Omit<IndustrialSource,"parts"> & {readonly parts:readonly (IndustrialSource["parts"][number]&{readonly id:string})[]};
export function photographedHouse(src:IdentifiedSource,style:Plan){
 const frame=sceneFrame(src),{a,origin,ownerCell}=frame;
 const key="kondratovo.lowerSlobodskaya."+src.id;
 const unit=Math.hypot(...style.axis),axis:XZ=[style.axis[0]/unit,style.axis[1]/unit];
 function form(s:Survey,local:boolean,detailed:boolean){
  let panes=0;
  const localize=(p:XZ):XZ=>[p[0]-(local?origin[0]:0),p[1]-(local?origin[1]:0)];
  for(const [j,p] of src.parts.entries())for(const [i,f] of p.fragments.entries()){
   const name=key+"."+j+"."+i,main=p.id===style.main,observed=main&&detailed,g=f.polygons[0]!,r=g.ring.map(v=>localize(a(v)));
   const e=observed?style.eave:p.heightM;
   const G=observed&&style.mode==="steepGable"?gableProfile({sourceHeightM:p.heightM,eaveM:e,ridgeM:style.ridge,
    approximateRangeM:[style.ridge-.8,style.ridge+.8],across:axis,material:style.roof,stationIds:style.witnesses,atticLights:false},r,name,s):undefined;
   const H=observed&&style.mode==="crossHip"?hip(s,name,style.roof,style.tone,e,hipPlanes(r,axis,e,style.ridge,3.8)):undefined;
   for(const g of f.polygons)for(const [i,j,k] of g.top){
    const tri=[i,j,k].map(q=>localize(a(g.ring[q!]!)));
    if(G)G.slope(tri);
    else if(H)H.slope(tri);
    else s.tri(name+".originalCap","sourceRoof",style.roof,at(tri[0]!,e),at(tri[1]!,e),at(tri[2]!,e),[0,1,0]);
   }
   for(const [w,l] of f.walls.entries())for(let j=1;j<l.length;j++){
    const a0=a(l[j-1]!),b0=a(l[j]!),x=localize(a0),y=localize(b0),n=outside(a0,b0,[g.ring]),normal:XYZ=[n[0],0,n[1]];
    const id=name+".e"+w+"."+j,span=Math.hypot(x[0]-y[0],x[1]-y[1]);if(span<.001)continue;
    const u:XZ=[(y[0]-x[0])/span,(y[1]-x[1])/span],point=(d:number,Y:number,dn=0):XYZ=>[x[0]+d*u[0]+n[0]*dn,Y,x[1]+d*u[1]+n[1]*dn];
    const rect=(id0:string,ink:Ink,l:number,r:number,b:number,t:number,dn=0)=>{
     if(r-l>1e-5&&t-b>1e-5)s.quad(id+"."+id0,id0,ink,point(l,b,dn),point(r,b,dn),point(r,t,dn),point(l,t,dn),normal);
    };
    rect("foundation","seamConcrete",0,span,0,.26);
    if(!observed||!style.observedFaces.includes(w)||span<5)rect("sourceWall",style.tone,0,span,.26,e);
    else{
     const sill=[.26,3.16, e-.16];
     const count=style.mode==="crossHip"?w===1?2:3:w===2?3:2;
     const centres=count===3?[.20,.50,.80]:[.27,.71];
     for(let q=1;q<=2;q++){
      const b=sill[q-1]!,t=sill[q]!,lo=b+.69,hi=Math.min(t-.39,lo+1.36),off=q===2&&style.mode==="crossHip"?.10:0;
      let l0=0;
      for(const [j,f] of centres.entries()){
       const centre=f*span,half=(j===1&&style.mode==="steepGable"?.59:.49),l=centre-half,r=centre+half;
       rect("brickField",style.tone,l0,l,b+off,t);
       rect("brickField",style.tone,l,r,b+off,lo);
       rect("brickField",style.tone,l,r,hi,t);
       const fr=s.lod==="far"?0:.062,side=style.mode==="crossHip"?"frame":"door";
       if(fr>0){
        rect("lintel",side,l,r,hi-fr,hi,-.018);
        rect("windowSill","sill",l,r,lo,lo+fr,-.018);
        rect("windowFrame",side,l,l+fr,lo+fr,hi-fr,-.018);
        rect("windowFrame",side,r-fr,r,lo+fr,hi-fr,-.018);
       }
       rect("windowGlazing","glass2",l+fr,r-fr,lo+fr,hi-fr,-.042);
       if(s.lod==="near")rect("oneMullion",side,centre-.025,centre+.025,lo+fr,hi-fr,-.012);
       panes++;l0=r;
      }
      rect("brickField",style.tone,l0,span,b+off,t);
      if(off>0)rect("paleStringCourse","sill",0,span,b,b+off);
     }
     rect("eaveFlash",style.roof,0,span,e-.16,e);
    }
    G?.wall(id+".roofClosure",x,y,style.tone,normal);
    H?.close(id+".hipClosure",x,y,normal);
    if(H&&w===2&&style.mode==="crossHip"){
     const c=span*.43,lo=c-2.27,hi=c+2.27,peak=style.ridge+.39;
     s.tri(id+".crossGable","streetGable",style.tone,point(lo,e),point(hi,e),point(c,peak),normal);
     const rear=(x0:number):XYZ=>{
      const [x,,z]=point(x0,e,-3.18);
      // The rear cap is welded down into the real hip surface, never
      // suspended at a guessed horizontal ridge height.
      return [x,H.height([x,z])-.012,z];
     };
     s.quad(id+".crossRoofL","crossRoofSlope",style.roof,point(lo,e),rear(lo),rear(c),point(c,peak),[0,1,0]);
     s.quad(id+".crossRoofR","crossRoofSlope",style.roof,point(c,peak),rear(c),rear(hi),point(hi,e),[0,1,0]);
    }
    if(observed&&w===2&&style.mode==="steepGable"){
     // Pair of screened high openings on the front attic only.
     for(const m of [.46,.59]){
      rect("atticFrame","door",span*m-.37,span*m+.37,6.12,7.27,.023);
      rect("pairedAtticLight","glass2",span*m-.30,span*m+.30,6.18,7.21,.037);
     }
    }
   }
  }
  return {sourceGroup:src.id,verifiedStations:style.witnesses.length,windowBays:panes,archiveEntrances:0};
 }
 const draw=(s:Survey,cell?:string,detailed=true)=>{
  if(cell!==undefined&&cell!==ownerCell)return;
  return form(s,false,detailed);
 };
 const card=observedCard("perm-kondratovo-lower-slobodskaya-"+src.id,style.label,"Пермь / Кондратово / Слободская",
  "Архивный контур; крыша, кирпич и проёмы сверены по публичным панорамам. Закрытая территория не моделируется.",lod=>{const s=new Survey(lod);return s.model(form(s,true,true));});
 return {src,frame,draw,card} as const;
}