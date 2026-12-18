import {nearSideElevation} from "../chunks/15-21491-9902/northeast-tower-street/west-elevation";
import type {AreaTile,ArchiveBuilding,CM} from "../area/types";
import {observedCard,Survey,type Ink,type XYZ} from "../../../construction/observed-model";

/** Per-owner frozen specification. The 96 m cell is only a way to load the
 * existing joined survey polygon once; it is not a second geometry store. */
export type FaceStrip=readonly [kind:string,ink:Ink,u0:number,u1:number,y0:number,y1:number,projection?:number];
export type FrontMass={part:string;edge:number;finish:Ink;bands:readonly FaceStrip[];farBands?:readonly FaceStrip[];thinPanes?:boolean};
type RidgeMass={part:string;pitch:number;ends:number;ink?:Ink;cross?:{edge:number;centre:number;width:number;pitch:number;reach:number}};
export interface RoughNeSpec {
 id:string; class:"dwelling"|"outbuilding"|"mixed"|"public"; numbers:readonly string[];
 residentialParts:readonly string[]; boundary:"inside"|"border";
 photo?:"white-brick-tower"|"yellow-hip"|"cream-gable"|"ochre-clipped-gable"; wallGroups?:{brick:readonly number[];white:readonly number[];glass:readonly number[]}; stations?:readonly string[];
 /** A separate public direction; never conflate with the original first-pass public wall receipts. */
 secondaryStations?:readonly string[];
 /** Large shapes observed on particular, recorded public-facing walls.
  * Width fractions are measured along that unchanged wall; elevations
  * and optional relief remain local metres. Other edges use the draft. */
 fronts?:readonly FrontMass[];
 roofMass?:readonly RidgeMass[];
 /** Ordinary residential entrances that coincide with the source exterior;
  * [source point id, part id, polygon, ring edge, easting cm, northing cm]. */
 doors?:readonly (readonly [string,string,number,number,number,number])[];
}
type Pt=[number,number];
const wallInk:Ink="pale", smallInk:Ink="panelConcrete";
const metric=(p:CM):Pt=>[p[0]/100,p[1]/100];
const area=(r:readonly Pt[])=>r.reduce((s,a,i)=>{const b=r[(i+1)%r.length]!;return s+a[0]*b[1]-b[0]*a[1]},0);
const dot=(p:Pt,t:Pt)=>p[0]*t[0]+p[1]*t[1];
function clip(r:Pt[],n:Pt,c:number,dir:number){
 const out:Pt[]=[];for(let i=0;i<r.length;i++){const a=r[i]!,b=r[(i+1)%r.length]!,da=(dot(a,n)-c)*dir,db=(dot(b,n)-c)*dir;
 if(da>=-1e-8)out.push(a);if((da>0&&db<0)||(da<0&&db>0)){const t=da/(da-db);out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}}
 return out;
}
/** Intersect each surveyed roof triangle with the four hips. No cap vertex
 * outside a concave outline, no bridge across a notch or courtyard. */
function hips(r:Pt[],height:number,pitch=.40,endWeight=1,twig?:RidgeMass["cross"]){
 let axis:Pt=[1,0],best=0;
 for(let i=0;i<r.length;i++){const a=r[i]!,b=r[(i+1)%r.length]!,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);if(l>best){best=l;axis=[dx/l,dz/l];}}
 const cross:Pt=[-axis[1],axis[0]],v=r.map(p=>dot(p,axis)),u=r.map(p=>dot(p,cross));
 const minU=Math.min(...u),maxU=Math.max(...u),minV=Math.min(...v),maxV=Math.max(...v);
 const planes:[Pt,number][]=[[cross,-minU],[[-cross[0],-cross[1]],maxU]];
 if(endWeight>0)planes.push([[axis[0]*endWeight,axis[1]*endWeight],-minV*endWeight],[[-axis[0]*endWeight,-axis[1]*endWeight],maxV*endWeight]);
 type Plane=[Pt,number];
 const main:Plane[]=planes.map(([v,c])=>[[v[0]*pitch,v[1]*pitch],c*pitch]);
 // A street-facing cross-gable joins the recorded main roof, not the
 // foundation. Two side planes resolve the triangular facade. A third
 // ramps it back to the main roof toward the visible ridge junction.
 const across:Plane[]=[];
 if(twig){
  const a=r[twig.edge],b=r[(twig.edge+1)%r.length];
  if(a&&b){
   const ex=b[0]-a[0],ez=b[1]-a[1],l=Math.hypot(ex,ez);
   if(l>.1){
    const t:Pt=[ex/l,ez/l],k=Math.sign(area(r)),n:Pt=[-t[1]*k,t[0]*k],
      u=dot(t,a)+l*twig.centre,half=l*twig.width*.5;
    const gain=half*twig.pitch/twig.reach;
    across.push([[t[0]*twig.pitch,t[1]*twig.pitch],(half-u)*twig.pitch],
     [[-t[0]*twig.pitch,-t[1]*twig.pitch],(half+u)*twig.pitch],
     [[-n[0]*gain,-n[1]*gain],half*twig.pitch+dot(n,a)*gain]);
   }
  }
 }
 const value=(p:Pt,q:Plane)=>dot(p,q[0])+q[1];
 const cmp=(r:Pt[],a:Plane,b:Plane,dir:number)=>clip(r,[a[0][0]-b[0][0],a[0][1]-b[0][1]],b[1]-a[1],dir);
 const patches=(t:Pt[],set:Plane[])=>set.map((q,i)=>({plane:q,base:set.reduce((r,p,j)=>i===j?r:cmp(r,q,p,-1),t)})).filter(a=>a.base.length>=3);
 const output=(tri:Pt[],plane:Plane,emit:(a:XYZ,b:XYZ,c:XYZ)=>void)=>{
  const v=(p:Pt):XYZ=>[p[0],height+Math.max(0,value(p,plane)),p[1]];
  for(let i=2;i<tri.length;i++)emit(v(tri[0]!),v(tri[i-1]!),v(tri[i]!));
 };
 function visit(t:Pt[],emit:(a:XYZ,b:XYZ,c:XYZ)=>void){
 for(const q of patches(t,main)){
  if(!across.length){output(q.base,q.plane,emit);continue;}
  for(const s of patches(q.base,across)){
   output(cmp(s.base,q.plane,s.plane,1),q.plane,emit);
   output(cmp(s.base,s.plane,q.plane,1),s.plane,emit);
  }
 }}
 return {visit,top:(p:Pt)=>height+Math.max(0,Math.min(...main.map(q=>value(p,q))),across.length?Math.min(...across.map(q=>value(p,q))):0)};
}
export function roughNortheast(sheet:unknown,spec:RoughNeSpec){
 const source=(sheet as {tiles:AreaTile[]}).tiles.flatMap(t=>t.buildings).find(b=>b.id===spec.id);
 if(!source)throw Error("Missing NE source owner "+spec.id);
 const house:ArchiveBuilding=source;
 const bounds=house.parts.flatMap(p=>p.polys.flatMap(s=>s.rings[0]!.map(metric)));
 const cx=(Math.min(...bounds.map(p=>p[0]))+Math.max(...bounds.map(p=>p[0])))/2;
 const cz=(Math.min(...bounds.map(p=>p[1]))+Math.max(...bounds.map(p=>p[1])))/2;
 const label=spec.numbers.length?spec.numbers.join(" / "):spec.id;
 const description=(spec.photo||spec.fronts?.length)?"Часть фасада сверена с уличными панорамами. Прочие стороны и детали черновые.":"Черновой объём по архивной геометрии. Фасады и кровля не подтверждены панорамой.";
 function draw(d:Survey,center:boolean,mode:"panorama"|"archive"){
 let windows=0,doors=0,unknown=0;
 for(const part of house.parts)for(const [pi,poly] of part.polys.entries()){
  const id="kondratovo.ne."+spec.id+".p"+part.id+".s"+pi;
  const rings=poly.rings.map(r=>r.map(p=>{const [x,z]=metric(p);return [x-(center?cx:0),z-(center?cz:0)] as Pt;}));
  const points=[...rings.flat(),...(poly.extra??[]).map(p=>{const [x,z]=metric(p);return [x-(center?cx:0),z-(center?cz:0)] as Pt;})];
  const h=part.h, photos=mode==="panorama",isTower=photos&&spec.photo==="white-brick-tower"&&part.id==="4499840500";
  const isHouse=spec.residentialParts.includes(part.id);
  const creamUpper=photos&&spec.photo==="cream-gable"&&part.id==="6985987590", clipped=photos&&spec.photo==="ochre-clipped-gable"&&part.id===spec.id;
  const mass=photos?spec.roofMass?.find(q=>q.part===part.id):undefined;
  const hip=h===null||!photos?undefined:mass?hips(rings[0]!,h,mass.pitch,mass.ends,mass.cross):creamUpper?hips(rings[0]!,h,1.0,0):clipped?hips(rings[0]!,h,.87,1.75):spec.photo==="yellow-hip"&&part.id===spec.id?hips(rings[0]!,h):undefined;
  const atTop=(p:Pt,y:number):XYZ=>[p[0],y,p[1]];
  for(let i=0;i<poly.roof.length;i+=3){const t=[0,1,2].map(j=>points[poly.roof[i+j]!]!);
   if(hip)hip.visit(t,(a,b,c)=>d.tri(id+".roof","partialPhotoRoof",mass?.ink??"brownSlateRoof",a,b,c,[0,1,0]));
   else d.tri(id+".roof",h===null?"sourceFootprint":"sourceHeightDraftRoof",h===null?"stone":"roof",atTop(t[0]!,h??.013),atTop(t[1]!,h??.013),atTop(t[2]!,h??.013),[0,1,0]);}
  if(h===null){unknown++;continue;}
  for(const [ri,r] of rings.entries()){
   const sign=Math.sign(area(r))*(ri>0?-1:1);
   for(let i=0;i<r.length;i++){
    const a=r[i]!,b=r[(i+1)%r.length]!,len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.01)continue;
    const t:Pt=[(b[0]-a[0])/len,(b[1]-a[1])/len],n:Pt=[t[1]*sign,-t[0]*sign],away:XYZ=[n[0],0,n[1]];
    const at=(u:number,y:number,offset=0):XYZ=>[a[0]+t[0]*u+n[0]*offset,y,a[1]+t[1]*u+n[1]*offset];
    const wall=id+".w"+ri+"."+i;
    const rect=(tag:string,ink:Ink,u:number,v:number,lo:number,hi:number,offset=0)=>{
     if(v-u>.015&&hi-lo>.015)d.quad(wall+"."+tag,tag,ink,at(u,lo,offset),at(v,lo,offset),at(v,hi,offset),at(u,hi,offset),away);};
    const towerFinish=isTower&&ri===0?(spec.wallGroups?.brick.includes(i)?"russet":spec.wallGroups?.white.includes(i)?"chalk":spec.wallGroups?.glass.includes(i)?"glass2":undefined):undefined;

    const verifiedEast=photos&&ri===0&&((spec.photo==="yellow-hip"&&n[0]>.35)||
      (spec.photo==="cream-gable"&&isHouse&&(n[0]>.36||n[1]<-.60))||(clipped&&(n[0]<-.35||n[1]>.75)));
    const frontage=photos&&ri===0&&pi===0?spec.fronts?.find(f=>f.part===part.id&&f.edge===i):undefined;
    const mural:Ink=frontage?.finish??(towerFinish?towerFinish:verifiedEast?(creamUpper?"pale":"warmBrick"):isHouse?wallInk:smallInk);
    rect("masonry",mural,0,len,0,h);
    if(hip){const cuts=[0,1]; // Clip the same four roof planes along the exterior boundary, even at reentrant corners.
     const polyline=[a,b,[(a[0]+b[0])/2+.0001*n[0],(a[1]+b[1])/2+.0001*n[1]] as Pt];
     hip.visit(polyline,(v1,v2,v3)=>{for(const v of [v1,v2,v3]){const u=((v[0]-a[0])*t[0]+(v[2]-a[1])*t[1])/len;if(u>0&&u<1)cuts.push(u);}});
     cuts.sort((x,y)=>x-y);for(let j=1;j<cuts.length;j++){const u=cuts[j-1]!*len,v=cuts[j]!*len;
      if(v-u<.002)continue;const high=(s:number)=>hip.top([a[0]+t[0]*s,a[1]+t[1]*s]);d.quad(wall+".attic","partialPhotoGableWall",mural,at(u,h),at(v,h),at(v,high(v)),at(u,high(u)),away);}}
    if(creamUpper&&verifiedEast&&hip&&d.lod!=="far"&&len>5){
     // The short gable is seen obliquely in two saved views. Put high glazing
     // only below a real cut in the sloping roof, never on a hidden end.
     for(const f of [.30,.50,.70]){const u=len*f,p:Pt=[a[0]+t[0]*u,a[1]+t[1]*u],clear=hip.top(p)-h;
      if(clear>1.8)rect("partialHighGableOpening","glass2",u-.25,u+.25,h+.40,h+1.53,.042);}
    }
    if(frontage){
     // An observed broad face has no generated window grid over its bays.
     // Its measured wall line is unchanged; shallow trims intersect it.
     for(const [kind,ink,from,to,bot,top,projection] of (d.lod==="far"?frontage.farBands??frontage.bands:frontage.bands)){
      const u=from*len,v=to*len,lo=Math.max(0,bot),hi=Math.min(h-.015,top);
      if(v-u<.04||hi-lo<.04)continue;
      // Near-visible planes are enough for glass on a solid recessed
      // facade. Model the supporting piers/trim in volume, not hidden
      // rear and return faces for dozens of flush display panes.
      const pane=kind.includes("Glazing");
      const remoteFace=d.lod==="far"&&frontage.farBands!==undefined;
      if(projection!==undefined&&!(frontage.thinPanes&&pane)&&!remoteFace){
       const depth=projection+.018,anchor=at((u+v)*.5,(hi+lo)*.5,depth*.5-.018);
       d.box(wall+"."+kind,kind,ink,anchor,t,n,v-u,hi-lo,depth);
      }else rect(kind,ink,u,v,lo,hi,projection??.022);
      if(kind.includes("Glazing")){
       windows++;
       // A broad recessed opening reads as a single dark block at a
       // distance. The near view retains the principal opening frame
       // without inventing small hardware, shutters or ornament.
       if(d.lod==="near"&&v-u>.55&&hi-lo>.70){
        const metal=spec.class==="public"?"frame":"shopCharcoal",skin=(projection??.022)+.006;
        const w=Math.min(.062,(v-u)*.08),j="observedFacadeGlazingFrame";
        rect(j,metal,u,u+w,lo,hi,skin);rect(j,metal,v-w,v,lo,hi,skin);
        rect(j,metal,u+w,v-w,lo,lo+w,skin);rect(j,metal,u+w,v-w,hi-w,hi,skin);
        if(v-u>1.45)rect(j,metal,(u+v)*.5-w*.45,(u+v)*.5+w*.45,lo+w,hi-w,skin);
       }
      }
     }
     continue;
    }
    if(d.lod==="far"){if(towerFinish&&len>4){
     const nBay=Math.min(8,Math.max(1,Math.round(len/6)));for(let k=0;k<nBay;k++){const a=(k+.20)*len/nBay,b=(k+.53)*len/nBay;
      rect("partialPhotoDistantBay",towerFinish==="glass2"?"chalk":"glass2",a,b,2.4,h-.6,.029);}}
     continue;}
    if(towerFinish){windows+=nearSideElevation(rect,len,h,towerFinish,d.lod);}else{
    // Openings on an unreviewed dwelling are indicated, not source evidence. No
    // speculative entrances or equipment on anonymous and non-residential shells.
    if(ri===0&&len>1.3&&h>1){rect("draftPlinth","stone",0,len,0,Math.min(.4,h*.18),.011);
     if(!hip)rect("draftCoping","zinc",0,len,h-.11,h,.014);}
    if(ri===0&&isHouse&&len>3.7&&h>4.5){
     const rows=Math.min(18,Math.max(1,Math.round(h/3.05))),cols=Math.min(18,Math.max(1,Math.floor(len/4.15)));
     const anchors=(spec.doors??[]).filter(q=>q[1]===part.id&&q[2]===pi&&q[3]===i);
     for(let c=0;c<cols;c++){const u=len*(c+.5)/cols;
      const half=Math.min(.72,len/cols*.37);
      for(let j=0;j<rows;j++){
       if(j===0&&anchors.some(q=>Math.abs(dot([q[4]/100-(center?cx:0)-a[0],q[5]/100-(center?cz:0)-a[1]],t)-u)<1.50))continue;
       const bot=(j+.26)*h/rows,top=Math.min(h-.25,bot+Math.min(1.43,h/rows*.61));
       rect(verifiedEast?"partialPhotoOpening":"inferredOpening","glass2",u-half,u+half,bot,top,.048);windows++;
       if(d.lod==="near"&&verifiedEast){rect("partialPhotoMullion","frame",u-.023,u+.023,bot,top,.058);rect("partialPhotoSill","sill",u-half-.04,u+half+.04,bot-.05,bot,.059);}
      }}
    }
    }
    if(!ri)for(const q of spec.doors??[])if(q[1]===part.id&&q[2]===pi&&q[3]===i){
      const u=dot([q[4]/100-(center?cx:0)-a[0],q[5]/100-(center?cz:0)-a[1]],t);
      rect("mappedResidentialEntry"+q[0],"door",Math.max(0,u-.52),Math.min(len,u+.52),.06,Math.min(2.13,h-.08),.065);doors++;}
   }
  }
 }
 return {windows,doors,unknown};
 }
 const place=(d:Survey,mode:"panorama"|"archive"="panorama")=>draw(d,false,mode);
 const card=observedCard("kondratovo-draft-"+spec.id,"Кондратово · "+label,"Пермь / Кондратово / Черновые здания",description,lod=>{
  const d=new Survey(lod),f=draw(d,true,"panorama");return d.model({"Source group":spec.id,"Evidence":(spec.photo||spec.fronts?.length)?"partial exterior; unobserved elsewhere":"map-backed rough massing; inferred facade","Boundary":spec.boundary,"Mapped residential entrances":f.doors,"Missing heights":f.unknown});});
 return {place,card,spec,source:house};
}
