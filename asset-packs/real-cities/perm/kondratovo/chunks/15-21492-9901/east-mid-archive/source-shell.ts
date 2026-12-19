import {paintYablokovaOliveGable} from "./observed-yablokova-olive-gable";
import {paintYablokovaLowWing} from "./observed-yablokova-low-wing";
import {Survey,observedCard,type XYZ,type XZ} from "../../../../../construction/observed-model";
import {baseFacadeStyle,paintBaseFacade,type BaseFacadeWall} from "../../../construction/base-facade";
import {eastFacadeEvidence,eastProfile} from "./facade-evidence";
import {paintObservedStreetFront} from "./panorama-fronts";
import {paintYablokovaTwinFront} from "./twin-fronts";
import {paintYablokovaFourFront} from "./four-front";

/** Preserve every source part, cap triangle, ring and lower extent. */
interface Source {id:string;parts:{id:string;h:number;minH:number;polys:{rings:number[][][];roof:number[]}[]}[]}
type ArchiveMode="panorama"|"archive";
type SelectedWall={part:number;poly:number;ring:number;edge:number;length:number;hit:number;dist:number};
const xy=(p:number[]):XZ=>[p[0]!/100,p[1]!/100];

export function archiveOwner(src:Source){
 const points=src.parts.flatMap(p=>p.polys.flatMap(s=>s.rings.flat()));
 const axisCenter=(i:number)=>.5*(Math.min(...points.map(p=>p[i]!/100))+Math.max(...points.map(p=>p[i]!/100)));
 const cx=axisCenter(0),cz=axisCenter(1);
 const sources=eastFacadeEvidence[src.id as keyof typeof eastFacadeEvidence];
 const entrances=new Map<string,number[]>();
 // Source point is matched to the nearest physical wall at ground level. Coincident
 // source heights are resolved to one host, so multipart exits are never doubled.
 for(const e of sources?.entrances??[]){
  const [ex,ez]=e.enu,candidates:SelectedWall[]=[];
  for(const [part,p] of src.parts.entries()){
   if(p.minH>.01)continue;
   for(const [poly,g] of p.polys.entries())for(const [ring,r] of g.rings.entries())for(const [edge,v] of r.entries()){
    const [x,z]=xy(v),[X,Z]=xy(r[(edge+1)%r.length]!),length=Math.hypot(X-x,Z-z);
    if(length<1.6)continue;
    const dx=(X-x)/length,dz=(Z-z)/length,hit=(ex!-x)*dx+(ez!-z)*dz,dist=Math.abs((ex!-x)*dz-(ez!-z)*dx);
    if(dist<.13&&hit>.80&&hit<length-.80)candidates.push({part,poly,ring,edge,length,hit,dist});
   }
  }
  candidates.sort((a,b)=>a.dist-b.dist||a.length-b.length||a.part-b.part);
  const a=candidates[0];if(!a)continue;
  const key=[a.part,a.poly,a.ring,a.edge].join("/"),list=entrances.get(key)??[];
  list.push(a.hit);entrances.set(key,list);
 }
 function draw(s:Survey,center=false,detail=true){
  const pos=(p:number[],y:number):XYZ=>[p[0]!/100-(center?cx:0),y,p[1]!/100-(center?cz:0)];
  let modeledEntrances=0,modeledWindows=0;
  for(const [pi,p] of src.parts.entries())for(const [j,g] of p.polys.entries()){
   const tag="archiveEastMid."+src.id+"."+p.id+"."+j;
   const photo=eastProfile(src.id,p.h,p.minH);
   const style=baseFacadeStyle(src.id,p.h-p.minH,undefined,p.h<3.25?"urban-structure":photo?.kind,photo?.style);
   const vertices=g.rings.flat();
   for(let i=0;i<g.roof.length;i+=3)s.tri(tag+".roof","archiveRoof",detail?style.roof:"roof",pos(vertices[g.roof[i]!]!,p.h),pos(vertices[g.roof[i+1]!]!,p.h),pos(vertices[g.roof[i+2]!]!,p.h),[0,1,0]);
   for(const [ri,r] of g.rings.entries()){
    const signed=r.reduce((a,v,i)=>{const w=r[(i+1)%r.length]!;return a+v[0]!*w[1]!-w[0]!*v[1]!;},0);
    const orientation=Math.sign(signed)*(ri===0?1:-1);
    for(const [i,v] of r.entries()){
     const w=r[(i+1)%r.length]!,dx=w[0]!-v[0]!,dz=w[1]!-v[1]!,l=Math.hypot(dx,dz);
     if(l<1)continue;
     const a=pos(v,p.minH),b=pos(w,p.minH),out:XYZ=[orientation*dz/l,0,-orientation*dx/l],key=tag+".wall"+ri+"."+i;
     if(!detail){s.quad(key,"archiveWall","stone",a,b,pos(w,p.h),pos(v,p.h),out);continue;}
     const e=entrances.get([pi,j,ri,i].join("/"));
     const wall:BaseFacadeWall={id:key,a:[a[0],a[2]],b:[b[0],b[2]],outward:[out[0],out[2]],bottom:p.minH,top:p.h,
      blank:p.h-p.minH<3.2&&!e,...(e?{entriesAt:e}:{entryAt:null})};
     const f=paintYablokovaOliveGable(s,src.id,p.id,j,ri,i,wall)??paintYablokovaLowWing(s,src.id,p.id,j,ri,i,wall)??paintYablokovaFourFront(s,src.id,p.id,j,ri,i,wall,style)??paintYablokovaTwinFront(s,src.id,p.id,j,ri,i,wall,style)??paintObservedStreetFront(s,src.id,p.id,j,ri,i,wall,style)??paintBaseFacade(s,wall,style);
     modeledWindows+=f.windowCount;modeledEntrances+=e?.length??0;
    }
   }
  }
  return {sourceGroup:src.id,sourcePartCount:src.parts.length,maxHeightM:Math.max(...src.parts.map(p=>p.h)),sourceFrame:"perm-kondratovo-enu-v1",
   sourceEntranceCount:sources?.entrances.length??0,modeledEntrances,modeledWindows,
   evidence:sources?"source shell and panoramas; coarse finish":"source shell; schematic facade"};
 }
 const card=observedCard("perm-kondratovo-archive-"+src.id,"Кондратово · "+src.id,"Пермь / Кондратово / Восток","Геометрия MapToGame, материалы и окна первого прохода.",lod=>{const s=new Survey(lod);return s.model(draw(s,true));});
 return {place:(s:Survey,mode:ArchiveMode="panorama",detail=true)=>draw(s,false,detail&&mode!=="archive"),card};
}
