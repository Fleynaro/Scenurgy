import {observedCard,Survey,type Ink,type XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";

/** Real public exterior at number 8. Four separate archived volumes share one
 * owner; the imagery specifies the public finishes but not the layout. No
 * inferred routes, doors, interiors, signage or clinical facility details. */
const key="kondratovo.6280009180";
type P=readonly [number,number];
const p=(a:number[]):P=>[a[0]!,a[1]!];
const all=source.parts.flatMap(o=>o.fragments.flatMap(f=>f.polygons.map(g=>({part:o.id,lo:f.minHeightM,hi:o.heightM,ring:g.ring.map(p)}))));
const xx=all.flatMap(o=>o.ring.map(p=>p[0])),zz=all.flatMap(o=>o.ring.map(p=>p[1]));
const exact=[Math.min(...xx),Math.min(...zz),Math.max(...xx),Math.max(...zz)] as const;
const x0=(exact[0]+exact[2])/2,z0=(exact[1]+exact[3])/2;
const owner="x"+Math.floor(x0/96)+"-z"+Math.floor(z0/96);
const bounds=[exact[0]-.0002,exact[1]-.0002,exact[2]+.0002,exact[3]+.0002] as const;
const profile={
 "5650943597.12":{bays:5,accent:[1,3],ref:"2026-09-15:1408514456_648914269_23_1788417937"},
 "5650943597.3":{bays:5,accent:[0,2,4],ref:"2026-09-15:1408513200_648910907_23_1788417878"},
 "5650943597.16":{bays:5,accent:[1,3],ref:"2026-09-15:1408507710_648914294_23_1788418030"},
} as const;
const streetFace={
 "5650943597.3":{columns:[.06,.185,.485,.627,.782,.940],piers:[[.237,.444]],windowHalf:.039},
 "5650943597.1":{columns:[.15,.388,.642,.877],piers:[],windowHalf:.080},
 "5650943597.16":{columns:[.103,.242,.383,.523,.936],piers:[[.575,.787]],windowHalf:.036},
} as const;
export const artemyevskayaClinicStreetEvidence={
 walls:Object.keys(streetFace),basis:"projected broad exterior pattern, not precise facade survey",
 dates:["2025-09-15","2026-09-15"],
 stations:["1408509810_648908413_23_1758788974","1408507514_648907270_23_1788418860","1408507435_648910266_23_1758788978"],
};

export const artemyevskayaClinicEvidence=profile;
export const artemyevskayaClinicSource=source;

function inside(x:number,z:number,r:readonly P[]){
 let contains=false;
 for(let i=0,j=r.length-1;i<r.length;j=i++){
  const [a,b]=r[i]!,[c,d]=r[j]!;
  if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)contains=!contains;
 }
 return contains;
}

/** Direction comes from source footprints, not path ordering. Wings and the
 * street canopy are separate archive volumes; bury a shared face below the
 * adjoining roof instead of double-painting two coplanar walls. */
function site(ag:Survey,local=false,detailed=true){
 let paintedWalls=0,panes=0,sourceWalls=0;
 const model=(a:P,y:number):XYZ=>[a[0]-(local?x0:0),y,a[1]-(local?z0:0)];
 for(const o of source.parts)for(const f of o.fragments){
  const k=key+".p"+o.id,r=f.polygons[0]!.ring.map(p);
  for(const [a,b,c] of f.polygons[0]!.top)
   ag.tri(k+".roof","archiveClinicRoof",detailed?"weatheredAnthraciteRoof":"roof",model(r[a!]!,o.heightM),model(r[b!]!,o.heightM),model(r[c!]!,o.heightM),[0,1,0]);
  for(const [i,l] of f.physicalWallRuns.entries())for(let j=1;j<l.length;j++){
   const a=p(l[j-1]!),b=p(l[j]!),dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<.01)continue;
   const midx=(a[0]+b[0])/2,midz=(a[1]+b[1])/2,ux=-dz/len,uz=dx/len;
   const sign=inside(midx+ux*.009,midz+uz*.009,r)?-1:1;
   const outward:XYZ=[ux*sign,0,uz*sign],x=midx+outward[0]*.009,z=midz+outward[2]*.009;
   const lo=Math.max(f.minHeightM,...all.filter(q=>q.part!==o.id&&q.lo<=f.minHeightM&&inside(x,z,q.ring)).map(q=>Math.min(o.heightM,q.hi)));
   const hi=o.heightM,id=k+".w"+i+"."+j; if(hi-lo<.005)continue;
   const row=profile[(o.id+"."+i) as keyof typeof profile];
   const pv=(q:number,y:number):XYZ=>model([a[0]+q*dx/len,a[1]+q*dz/len],y);
   let count=0;
   const rect=(low:number,high:number,bottom:number,top:number,ink:Ink,kind:string)=>{
    const y0=Math.max(lo,bottom),y1=Math.min(hi,top);
    if(high-low<.0001||y1-y0<.0001)return;
    ag.quad(id+"."+kind+"."+count++,kind,ink,pv(low,y0),pv(high,y0),pv(high,y1),pv(low,y1),outward);
   };
   sourceWalls++;
   const street=streetFace[(o.id+"."+i) as keyof typeof streetFace];
   if(detailed&&street){
    paintedWalls++;
    // Two independent public views establish the larger white pilasters,
    // interrupted dark glass stacks and two full-height ochre masonry bays.
    // These are flat exterior materials in the original plane, not openings or a new access route.
    const panels:readonly [number,number,"glazing"|"pier"][]=[
     ...street.columns.map(u=>[Math.max(0,u-street.windowHalf),Math.min(1,u+street.windowHalf),"glazing"] as [number,number,"glazing"]),
     ...street.piers.map(([a,b])=>[a,b,"pier"] as [number,number,"pier"])
    ].sort((a,b)=>a[0]-b[0]);
    rect(0,len,0,.29,"shopCharcoal","clinicPlinth");
    const eave=hi-.24,step=(eave-.29)/3;
    let cursor=0;
    for(const [a,b,type] of panels){
     const u=Math.max(cursor,a*len),v=b*len;if(v<=u)continue;
     rect(cursor,u,.29,eave,"chalk","streetClinicWhitePilaster");
     if(type==="pier"){
      rect(u,v,.29,eave,"mustardPanel","streetClinicOchrePier");
     }else{
      for(let f=0;f<3;f++){
       const y=.29+f*step,lower=y+step*.09,upper=y+step*.67;
       rect(u,v,y,lower,"shopCharcoal","verticalClinicShadow");
       rect(u,v,upper,y+step,"honey","verticalClinicWarmApron");
       if(ag.lod==="far")rect(u,v,lower,upper,"glass2","streetClinicGlazing");
       else{
        const frame=ag.lod==="near"?.071:.081,cap=ag.lod==="near"?.067:.037;
        rect(u,v,lower,lower+cap,"shopCharcoal","streetClinicMullion");
        rect(u,v,upper-cap,upper,"shopCharcoal","streetClinicMullion");
        rect(u,u+frame,lower+cap,upper-cap,"shopCharcoal","streetClinicMullion");
        rect(v-frame,v,lower+cap,upper-cap,"shopCharcoal","streetClinicMullion");
        const mid=(u+v)/2;
        if(ag.lod==="near"){
         rect(u+frame,mid-.028,lower+cap,upper-cap,f===1?"glass3":"glass2","streetClinicGlazing");
         rect(mid-.028,mid+.028,lower+cap,upper-cap,"shopCharcoal","streetClinicMullion");
         rect(mid+.028,v-frame,lower+cap,upper-cap,f===1?"glass3":"glass2","streetClinicGlazing");
        }else rect(u+frame,v-frame,lower+cap,upper-cap,"glass2","streetClinicGlazing");
       }
       if(upper>lo)panes++;
      }
     }
     cursor=v;
    }
    rect(cursor,len,.29,eave,"chalk","streetClinicWhitePilaster");
    rect(0,len,eave,hi,"chalk","clinicCap");
    continue;
   }
   if(!detailed||!row){
    rect(0,len,lo,hi,detailed?"chalk":"baseGray","clinicArchiveWall");continue;
   }
   paintedWalls++;
   rect(0,len,0,.29,"shopCharcoal","clinicPlinth");
   const pitch=(hi-.29-.28)/3,step=len/row.bays;
   for(let floor=0;floor<3;floor++){
    const y=.29+floor*pitch,lower=y+pitch*.23,upper=y+pitch*.83;
    for(let i=0;i<row.bays;i++){
     const x0=i*step,x1=(i+1)*step,wide=step*.55,a=x0+(step-wide)/2,b=a+wide;
     const ink:Ink=(row.accent as readonly number[]).includes(i)?"honey":"chalk";
     rect(x0,x1,y,lower,ink,"clinicLowerPanel");rect(x0,x1,upper,y+pitch,ink,"clinicUpperPanel");
     rect(x0,a,lower,upper,ink,"clinicJamb");rect(b,x1,lower,upper,ink,"clinicJamb");
     if(ag.lod==="far"){
      rect(a,b,lower,upper,"glass2","clinicWindow");
     }else{
      const horizontal=ag.lod==="near"?.071:0;
      rect(a,b,lower,lower+horizontal,"shopCharcoal","clinicWindowFrame");
      rect(a,b,upper-horizontal,upper,"shopCharcoal","clinicWindowFrame");
      const fw=ag.lod==="near"?.064:.083,w=(b-a)/2;
      for(let j=0;j<2;j++){
       const q=a+j*w,t=q+w;
       rect(q,q+fw,lower+horizontal,upper-horizontal,"shopCharcoal","clinicWindowFrame");
       rect(q+fw,t-fw,lower+horizontal,upper-horizontal,(i+floor)%6===1?"glass3":"glass2","clinicWindow");
       rect(t-fw,t,lower+horizontal,upper-horizontal,"shopCharcoal","clinicWindowFrame");
      }
     }
     if(upper>lo)panes++;
    }
   }
   rect(0,len,hi-.28,hi,"chalk","clinicCap");
  }
 }
 return {sourceGroup:source.id,sourceVolumes:source.parts.length,sourceWalls,paintedWalls,panes,roofMaxM:10,archiveEntrances:0,owner};
}
const card=observedCard("perm-kondratovo-artemyevskaya-clinic-6280009180","Кондратово, общественное здание №8","Пермь / Кондратово / Артемьевская",
 "Четыре исходных объёма MapToGame, пропорции без изменений. Бело-песочные панели и тёмные рамы по трём уличным панорамам.",lod=>{
  const s=new Survey(lod),f=site(s,true);return s.model(f);
 });
export const artemyevskayaClinic={source,cell:owner,bounds,card,
 place:(s:Survey,cell?:string,detailed=true)=>cell===undefined||cell===owner?site(s,false,detailed):undefined};
