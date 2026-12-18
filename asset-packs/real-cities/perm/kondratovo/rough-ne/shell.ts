import type {AreaTile,ArchiveBuilding,CM} from "../area/types";
import {observedCard,Survey,type Ink,type XYZ} from "../../../construction/observed-model";

/** Per-owner frozen specification. The 96 m cell is only a way to load the
 * existing joined survey polygon once; it is not a second geometry store. */
export interface RoughNeSpec {
 id:string; class:"dwelling"|"outbuilding"|"mixed"|"public"; numbers:readonly string[];
 residentialParts:readonly string[]; boundary:"inside"|"border";
 photo?:"white-brick-tower"|"yellow-hip"|"cream-gable"|"ochre-clipped-gable"; wallGroups?:{brick:readonly number[];white:readonly number[];glass:readonly number[]}; stations?:readonly string[];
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
function hips(r:Pt[],height:number,pitch=.40,endWeight=1){
 let axis:Pt=[1,0],best=0;
 for(let i=0;i<r.length;i++){const a=r[i]!,b=r[(i+1)%r.length]!,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);if(l>best){best=l;axis=[dx/l,dz/l];}}
 const cross:Pt=[-axis[1],axis[0]],v=r.map(p=>dot(p,axis)),u=r.map(p=>dot(p,cross));
 const minU=Math.min(...u),maxU=Math.max(...u),minV=Math.min(...v),maxV=Math.max(...v);
 const planes:[Pt,number][]=[[cross,-minU],[[-cross[0],-cross[1]],maxU]];
 if(endWeight>0)planes.push([[axis[0]*endWeight,axis[1]*endWeight],-minV*endWeight],[[-axis[0]*endWeight,-axis[1]*endWeight],maxV*endWeight]);
 const cap=(p:Pt,k:number)=>height+Math.max(0,dot(p,planes[k]![0])+planes[k]![1])*pitch;
 function visit(t:Pt[],emit:(a:XYZ,b:XYZ,c:XYZ)=>void){
 for(let k=0;k<planes.length;k++){const a=planes[k]!,rr=planes.reduce((p,b,i)=>i===k?p:clip(p,[a[0][0]-b[0][0],a[0][1]-b[0][1]],b[1]-a[1],-1),t);
 for(let i=2;i<rr.length;i++){const v=(p:Pt):XYZ=>[p[0],cap(p,k),p[1]];emit(v(rr[0]!),v(rr[i-1]!),v(rr[i]!));}}}
 return {visit,top:(p:Pt)=>Math.min(...planes.map((_,k)=>cap(p,k)))};
}
export function roughNortheast(sheet:unknown,spec:RoughNeSpec){
 const source=(sheet as {tiles:AreaTile[]}).tiles.flatMap(t=>t.buildings).find(b=>b.id===spec.id);
 if(!source)throw Error("Missing NE source owner "+spec.id);
 const house:ArchiveBuilding=source;
 const bounds=house.parts.flatMap(p=>p.polys.flatMap(s=>s.rings[0]!.map(metric)));
 const cx=(Math.min(...bounds.map(p=>p[0]))+Math.max(...bounds.map(p=>p[0])))/2;
 const cz=(Math.min(...bounds.map(p=>p[1]))+Math.max(...bounds.map(p=>p[1])))/2;
 const label=spec.numbers.length?spec.numbers.join(" / "):spec.id;
 const description=spec.photo?"Часть фасада сверена с уличными панорамами. Прочие стороны и детали черновые.":"Черновой объём по архивной геометрии. Фасады и кровля не подтверждены панорамой.";
 function draw(d:Survey,center:boolean,mode:"panorama"|"archive"){
 let windows=0,doors=0,unknown=0;
 for(const part of house.parts)for(const [pi,poly] of part.polys.entries()){
  const id="kondratovo.ne."+spec.id+".p"+part.id+".s"+pi;
  const rings=poly.rings.map(r=>r.map(p=>{const [x,z]=metric(p);return [x-(center?cx:0),z-(center?cz:0)] as Pt;}));
  const points=[...rings.flat(),...(poly.extra??[]).map(p=>{const [x,z]=metric(p);return [x-(center?cx:0),z-(center?cz:0)] as Pt;})];
  const h=part.h, photos=mode==="panorama",isTower=photos&&spec.photo==="white-brick-tower"&&part.id==="4499840500";
  const isHouse=spec.residentialParts.includes(part.id);
  const creamUpper=photos&&spec.photo==="cream-gable"&&part.id==="6985987590", clipped=photos&&spec.photo==="ochre-clipped-gable"&&part.id===spec.id;
  const hip=h===null||!photos?undefined:creamUpper?hips(rings[0]!,h,1.0,0):clipped?hips(rings[0]!,h,.87,1.75):spec.photo==="yellow-hip"&&part.id===spec.id?hips(rings[0]!,h):undefined;
  const atTop=(p:Pt,y:number):XYZ=>[p[0],y,p[1]];
  for(let i=0;i<poly.roof.length;i+=3){const t=[0,1,2].map(j=>points[poly.roof[i+j]!]!);
   if(hip)hip.visit(t,(a,b,c)=>d.tri(id+".roof","partialPhotoRoof","brownSlateRoof",a,b,c,[0,1,0]));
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
    const verifiedWest=Boolean(towerFinish);
    const verifiedEast=photos&&ri===0&&((spec.photo==="yellow-hip"&&n[0]>.35)||
      (spec.photo==="cream-gable"&&isHouse&&(n[0]>.36||n[1]<-.60))||(clipped&&(n[0]<-.35||n[1]>.75)));
    const mural:Ink=towerFinish?towerFinish:verifiedEast?(creamUpper?"pale":"warmBrick"):isHouse?wallInk:smallInk;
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
    if(d.lod==="far"){if(towerFinish&&len>4){
     const nBay=Math.min(8,Math.max(1,Math.round(len/6)));for(let k=0;k<nBay;k++){const a=(k+.20)*len/nBay,b=(k+.53)*len/nBay;
      rect("partialPhotoDistantBay",towerFinish==="glass2"?"chalk":"glass2",a,b,2.4,h-.6,.029);}}
     continue;}
    // Openings on an unreviewed dwelling are indicated, not source evidence. No
    // speculative entrances or equipment on anonymous and non-residential shells.
    if(ri===0&&len>1.3&&h>1){rect("draftPlinth","stone",0,len,0,Math.min(.4,h*.18),.011);
     if(!hip)rect("draftCoping","zinc",0,len,h-.11,h,.014);}
    if(ri===0&&isHouse&&len>3.7&&h>4.5){
     const rows=Math.min(18,Math.max(1,Math.round(h/3.05))),cols=Math.min(18,Math.max(1,Math.floor(len/(verifiedWest?3.05:4.15))));
     const anchors=(spec.doors??[]).filter(q=>q[1]===part.id&&q[2]===pi&&q[3]===i);
     for(let c=0;c<cols;c++){const u=len*(c+.5)/cols;const gl=verifiedWest&&(c%4===0||c%4===1);
      const half=Math.min(gl?1.12:.72,len/cols*.37);
      if(verifiedWest)rect("partialPhotoGlazingBay",gl?"glass2":towerFinish==="glass2"?"chalk":"darkBrick",u-half-.13,u+half+.13,1.9,h-.38,.027);
      for(let j=0;j<rows;j++){
       if(j===0&&anchors.some(q=>Math.abs(dot([q[4]/100-(center?cx:0)-a[0],q[5]/100-(center?cz:0)-a[1]],t)-u)<1.50))continue;
       const bot=(j+.26)*h/rows,top=Math.min(h-.25,bot+Math.min(gl?2.16:1.43,h/rows*.61));
       rect(verifiedWest||verifiedEast?"partialPhotoOpening":"inferredOpening",gl?"smokeGlass":"glass2",u-half,u+half,bot,top,.048);windows++;
       if(d.lod==="near"&&(verifiedWest||verifiedEast)){rect("partialPhotoMullion","frame",u-.023,u+.023,bot,top,.058);rect("partialPhotoSill","sill",u-half-.04,u+half+.04,bot-.05,bot,.059);}
      }}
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
  const d=new Survey(lod),f=draw(d,true,"panorama");return d.model({"Source group":spec.id,"Evidence":spec.photo?"partial exterior; unobserved elsewhere":"map-backed rough massing; inferred facade","Boundary":spec.boundary,"Mapped residential entrances":f.doors,"Missing heights":f.unknown});});
 return {place,card,spec,source:house};
}
