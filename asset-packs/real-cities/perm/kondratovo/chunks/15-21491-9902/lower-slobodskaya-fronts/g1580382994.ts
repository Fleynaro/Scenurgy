import {observedCard,Survey,type XYZ,type XZ,type Ink,type LOD} from "../../../../../construction/observed-model";
import source from "./g1580382994.source.json";
export const slobodskaya962=source;
type Box=readonly [number,number,number,number];
const cell="x5-z2", root="kondratovo.slob962.g1580382994.";
const up:XYZ=[0,1,0];
const pt=(p:readonly number[]):XZ=>[p[0]!,p[1]!];
const all=[...source.main.ring,...source.aux.ring];
const west=Math.min(...all.map(p=>p[0]!)),east=Math.max(...all.map(p=>p[0]!)),
 minZ=Math.min(...all.map(p=>p[1]!)),maxZ=Math.max(...all.map(p=>p[1]!));
const origin:XZ=[(west+east)/2,(minZ+maxZ)/2];
export const slobodskaya962Bounds:Readonly<Record<string,Box>>=Object.freeze({
 [cell]:[west-.92,minZ-.46,east+.15,maxZ+.45],
});
type Panel=readonly [number,number,number,number,number];
const bays:Readonly<Record<number,readonly Panel[]>>={
 2:[[.075,.23,5.54,7.04,1],[.29,.43,5.43,6.99,1],[.58,.73,5.39,7.02,1],[.75,.89,2.50,3.41,1]],
 3:[[.192,.276,5.46,7.39,1],[.461,.531,3.89,6.06,1],[.650,.843,2.60,4.09,2]],
 4:[[.28,.431,6.82,8.05,2],[.694,.837,6.94,8.04,2]],
};
const wallNormal=(a:XZ,b:XZ,d:number):XYZ=>{const l=Math.hypot(b[1]-a[1],b[0]-a[0]);return [d*(b[1]-a[1])/l,0,d*(a[0]-b[0])/l];};
function faceSign(r:XZ[]){
 return Math.sign(r.reduce((a,p,i)=>{const q=r[(i+1)%r.length]!;return a+p[0]*q[1]-p[1]*q[0];},0));
}
function draw(s:Survey,local:boolean,seen:boolean,showAux=true){
 const o=local?origin:[0,0];
 const at=(p:XZ,y:number):XYZ=>[p[0]-o[0]!,y,p[1]-o[1]!];
 const vtx=(p:readonly number[]):XYZ=>[p[0]!-o[0]!,p[1]!,p[2]!-o[1]!];
 let windows=0;
 for(const p of [source.main,source.aux]){
  const main=p.index===962,detail=seen&&main;
  if(!main&&!showAux)continue;
  const id=root+p.partId, ring=p.ring.map(pt),sign=faceSign(ring);
  const e=detail?source.review.eaveM:p.height;
  const wall:Ink=detail?"warmBrick":"pale",roof:Ink=detail?"brownSlateRoof":"roof";
  for(const [a,b,c] of detail?source.roof:p.rawRoof)
   s.tri(id+".roof",detail?"observedCrossGabledRoof":"archiveRoof",roof,vtx(a!),vtx(b!),vtx(c!),up);
  for(const [i,a] of ring.entries()){
   const b=ring[(i+1)%ring.length]!,n=wallNormal(a,b,sign),k=id+".face"+i;
   const P=(u:number,y:number,d=0):XYZ=>[a[0]+(b[0]-a[0])*u+n[0]*d-o[0]!,y,a[1]+(b[1]-a[1])*u+n[2]*d-o[1]!];
   const q=(name:string,kind:string,ink:Ink,u:number,v:number,y:number,h:number,d=.0)=>s.quad(k+"."+name,kind,ink,P(u,y,d),P(v,y,d),P(v,h,d),P(u,h,d),n);
   s.quad(k+".wall","sourceExactCottageWall",wall,at(a,0),at(b,0),at(b,e),at(a,e),n);
   if(!detail)continue;
   const border=source.borders[i]!;
   for(let j=1;j<border.length;j++){
    const [a,b]=[border[j-1]!,border[j]!],x=vtx(a),y=vtx(b);
    if(Math.hypot(x[0]-y[0],x[2]-y[2])<1e-6||Math.max(x[1],y[1])<e+1e-6)continue;
    s.quad(k+".gable","closedCrossGableWall",wall,[x[0],e,x[2]],[y[0],e,y[2]],y,x,n);
   }
   if(s.lod==="far")continue;
   const l=Math.hypot(b[0]-a[0],b[1]-a[1]);
   const t=(p:readonly number[])=>((p[0]!-a[0])*(b[0]-a[0])+(p[2]!-a[1])*(b[1]-a[1]))/(l*l);
   const env=(t0:number)=>{
    for(let i=1;i<border.length;i++){
     const a0=border[i-1]!,b0=border[i]!,lo=t(a0),hi=t(b0);
     if(t0>hi+1e-6||hi-lo<1e-7)continue;
     return a0[1]!+(b0[1]!-a0[1]!)*(t0-lo)/(hi-lo);
    }
    return border.at(-1)![1]!;
   };
   for(const [j,[a,b,y,ideal,panes]] of (bays[i]??[]).entries()){
    const top=Math.min(ideal,env(a)-.17,env(b)-.17);
    if(top-y<.43)continue;
    q("frame"+j,"observedDarkFrame","shopWalnut",a-.006,b+.006,y-.063,top+.059,.021);
    q("pane"+j,"observedStreetGlazing",j%2?"smokeGlass":"glass2",a,b,y,top,.033);
    for(let m=1;m<panes;m++){const c=a+(b-a)*m/panes;q("mullion"+j,"darkWindowMullion","shopWalnut",c-.003,c+.003,y,top,.041);}
    if(s.lod==="near")q("sill"+j,"stoneWindowSill","sill",a-.010,b+.010,y-.111,y-.061,.062);
    windows++;
   }
   if(i===3){
    q("plinth","streetSidePlinthBand","warmBand",.002,.998,0,.62,.016);
    q("portalFrame","staticDarkPortalFrame","shopWalnut",.045,.159,.53,3.21,.029);
    q("portalSurface","visibleStaticPortal","door",.055,.149,.58,3.14,.045);
    // One attached protective canopy and a second observed narrow gable hood.
    // Back edges start inside the facade, not behind independently drawn roofs.
    const hood=(k0:string,a:number,b:number,y:number,h:number,r:number)=>{
     const m=(a+b)*.5;
     s.quad(k+"."+k0,"connectedHoodRoof","brownSlateRoof",P(a,y,-.012),P(a,y-.13,r),P(m,h-.10,r),P(m,h,-.012),up);
     s.quad(k+"."+k0,"connectedHoodRoof","brownSlateRoof",P(m,h,-.012),P(m,h-.10,r),P(b,y-.13,r),P(b,y,-.012),up);
     s.tri(k+"."+k0+".end","hoodGableBoard","shopWalnut",P(a,y-.13,r),P(b,y-.13,r),P(m,h-.10,r),n);
    };
    hood("portalHood",.013,.366,3.68,4.41,.83);
    hood("tallWindowHood",.408,.612,6.18,7.62,.45);
    s.tri(k+".gableVent","witnessedSmallGableVent","shopWalnut",P(.337,9.20,.029),P(.413,9.20,.029),P(.375,9.56,.030),n);
   }
  }
 }
 return {windows,archivedHeightM:source.main.height,renderedCrestM:seen?source.review.crestM:source.main.height};
}
export function drawSlobodskaya962(s:Survey,active?:string,detailed=true,showArchiveShells=true){
 if(active&&active!==cell)return;
 return draw(s,false,detailed,showArchiveShells);
}
const build=(lod:LOD,photo=true)=>{const s=new Survey(lod);return s.model(draw(s,true,photo));};
const name="Кондратово / жилой дом на Слободской";
const card=observedCard("perm-kondratovo-lower-slobodskaya-1580382994",name,"Пермь / Кондратово / Жильё",
 "Проработанные фасады, видимые с улицы. Кровля по двум панорамам, архивные контуры сохранены.",build);
export const slobodskaya962Card={...card,fields:[...card.fields,{key:"heightMode",kind:"select" as const,label:"Высоты",
 options:[{value:"panorama",label:"По панорамам"},{value:"archive",label:"Исходные"}]}],build:(v:Readonly<Record<string,unknown>>)=>
 build(v.lod==="far"?"far":v.lod==="mid"?"mid":"near",v.heightMode!=="archive")};
