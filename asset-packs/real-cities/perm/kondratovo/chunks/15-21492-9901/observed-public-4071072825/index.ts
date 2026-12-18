import {observedCard,Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
import source from "./source.json";

/** Educational source exports the GENERALIZED rectangular envelope, not detailed
 * rooms or an exact footprint. The street-visible facade treatment is painted
 * on its existing envelope; no inferred door, route, or campus detail. */
const ring=source.ring.map(p=>[p[0]!,p[1]!] as XZ);
const x0=(ring[0]![0]+ring[2]![0])/2,z0=(ring[0]![1]+ring[2]![1])/2;
const owner="x9-z9";
const bounds=[
 Math.min(...ring.map(p=>p[0]))-.01,Math.min(...ring.map(p=>p[1]))-.01,
 Math.max(...ring.map(p=>p[0]))+.01,Math.max(...ring.map(p=>p[1]))+.01
] as const;
export const public4071072825Bounds={[owner]:bounds};
const id="kondratovo.4071072825";
const mainHeight=source.archiveHeightM;

type Course={to:number;ink:Ink;bays:number;pattern?:readonly Ink[]};
const red="civicApricot",green="civicGreen",sky="civicBlue",sand="civicCream",yellow="civicYellow",lime="civicLime";
const profiles:readonly (readonly Course[])[]=[
 // North: blue side of the nearest (east) wing to the right in plan, cream
 // centre and orange return to the west; observed from the NNE street.
 [{to:.16,ink:red,bays:3,pattern:[yellow,green]},
  {to:.49,ink:sand,bays:7,pattern:[lime,sky,sand]},
  {to:1,ink:sky,bays:8,pattern:[sand,lime,red,green]}],
 // East edge runs north to south in the archived polygon.
 [{to:.23,ink:sky,bays:2,pattern:[sky,red,green,lime]},
  {to:.31,ink:sand,bays:1},{to:1,ink:green,bays:9,pattern:[sand,sky,lime,red]}],
 // South edge runs east to west: green strip, cream pilasters, yellow end.
 [{to:.42,ink:green,bays:9,pattern:[red,sky,lime,sand]},
  {to:.68,ink:sand,bays:6,pattern:[sand,sky]},
  {to:1,ink:yellow,bays:5,pattern:[sky,lime,red]}],
 // The unobserved far elevation is intentionally an unclaimed neutral mass.
 [{to:1,ink:sand,bays:0}]
];

function draw(s:Survey,local=false){
 const v=(p:XZ,y:number):XYZ=>[p[0]-(local?x0:0),y,p[1]-(local?z0:0)];
 const east=(t:number):XZ=>[
  ring[1]![0]+t*(ring[2]![0]-ring[1]![0]),ring[1]![1]+t*(ring[2]![1]-ring[1]![1])];
 let portalFrames=0;
 for(let f=0;f<4;f++){
  const a=ring[f]!,b=ring[(f+1)%4]!,L=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const dx=(b[0]-a[0])/L,dz=(b[1]-a[1])/L,normal:XYZ=[-dz,0,dx];
  const p=(u:number,y:number,cut=0):XYZ=>v([a[0]+u*dx-cut*normal[0],a[1]+u*dz-cut*normal[2]],y);
  let serial=0;
  const rect=(u:number,w:number,y0:number,y1:number,ink:Ink,kind:string,cut=0)=>{
   if(w-u<.0004||y1-y0<.0004)return;
   s.quad(id+".facade"+f+"."+kind+"."+serial++,kind,ink,p(u,y0,cut),p(w,y0,cut),p(w,y1,cut),p(u,y1,cut),normal);
  };
  let start=0;
  for(const [section,{to,ink,bays,pattern}] of profiles[f]!.entries()){
   const end=to*L,D=end-start;
   rect(start,end,0,.37,"civicFoundation","approximateFacadePlinth");
   if(bays===0){
    rect(start,end,.37,mainHeight-.25,ink,"unsurveyedPlainWall");
   }else{
    const F=source.approximation.visibleWindowRows,pitch=(mainHeight-.62)/F,step=D/bays;
    for(let j=0;j<F;j++)for(let i=0;i<bays;i++){
     const x=start+i*step,bottom=.37+pitch*j,top=bottom+pitch;
     const c=pattern?.[(i+2*j+section)%pattern.length]??ink;
     const strip=pattern!==undefined && (i+3*j+f)%8!==4 && (i+j+section)%11!==6;
     const band=strip?c:ink,wide=step*(bays===1?.36:ink===sand?.51:.56),
      lo=bottom+pitch*.26,hi=bottom+pitch*.82,u=x+(step-wide)/2,w=u+wide;
     // Cut the glazing opening out of the flat facing: frames and glass don't z-fight the wall.
     rect(x,x+step,bottom,lo,ink,"plasterBelowWindows");
     rect(x,x+step,hi,top,ink,"plasterAboveWindows");
     rect(x,u,lo,hi,band,"paintedJamb");
     rect(w,x+step,lo,hi,band,"paintedJamb");
     if(s.lod==="far"){
      rect(u,w,lo,hi,"glass2","publicWindow");portalFrames++;
      continue;
     }
     const frame=s.lod==="near"?.064:.078,left=u+frame,right=w-frame;
     rect(u,w,lo,lo+frame,"frame","exteriorWindowFrame");
     rect(u,w,hi-frame,hi,"frame","exteriorWindowFrame");
     rect(u,left,lo+frame,hi-frame,"frame","exteriorWindowFrame");
     rect(right,w,lo+frame,hi-frame,"frame","exteriorWindowFrame");
     const endY=hi-frame,beginY=lo+frame,cut=s.lod==="near"?.034:0;
     if(cut>0){
      const lining="civicFoundation";
      s.quad(id+".inner"+f+"."+serial++,"windowReveal",lining,p(left,beginY),p(left,endY),p(left,endY,cut),p(left,beginY,cut),[dx,0,dz]);
      s.quad(id+".inner"+f+"."+serial++,"windowReveal",lining,p(right,beginY,cut),p(right,endY,cut),p(right,endY),p(right,beginY),[-dx,0,-dz]);
      s.quad(id+".inner"+f+"."+serial++,"windowReveal",lining,p(left,beginY,cut),p(right,beginY,cut),p(right,beginY),p(left,beginY),[0,1,0]);
      s.quad(id+".inner"+f+"."+serial++,"windowReveal",lining,p(left,endY),p(right,endY),p(right,endY,cut),p(left,endY,cut),[0,-1,0]);
      const mid=(left+right)*.5;
      rect(mid-.027,mid+.027,beginY,endY,"frame","exteriorWindowMullion",cut);
      rect(left,mid-.027,beginY,endY,(i+j+f)%4===1?"glass3":"glass2","publicWindow",cut);
      rect(mid+.027,right,beginY,endY,(i+j+f)%4===1?"glass3":"glass2","publicWindow",cut);
     }else rect(left,right,beginY,endY,"glass2","publicWindow");
     portalFrames++;
    }
   }
   rect(start,end,mainHeight-.25,mainHeight,ink,"flatFacadeCrown");
   start=end;
  }
 }
 const up=source.approximation.roofUpstandM;
 // The narrow cream upstand is visible from both public sides. It does not
 // overwrite the archived 9m main envelope or imply an extra usable floor.
 const a=east(.23),b=east(.31);
 const E:readonly XZ[]=[a,b,[b[0]-6.2,b[1]],[a[0]-6.2,a[1]]];
 s.quad(id+".mainRoof","archivedHeightRoof","roof",v(ring[0]!,mainHeight),v(ring[1]!,mainHeight),v(ring[2]!,mainHeight),v(ring[3]!,mainHeight),[0,1,0]);
 for(let f=0;f<4;f++){
  const a=E[f]!,b=E[(f+1)%4]!,dx=b[0]-a[0],dz=b[1]-a[1];
  s.quad(id+".upperBand."+f,"estimatedExteriorRoofUpstand","civicCream",v(a,mainHeight),v(b,mainHeight),v(b,up),v(a,up),[-dz,0,dx]);
 }
 s.quad(id+".upperCap","estimatedRoofUpstandCap","weatheredAnthraciteRoof",v(E[0]!,up),v(E[1]!,up),v(E[2]!,up),v(E[3]!,up),[0,1,0]);
 return {sourceGroup:source.owner,archiveHeightM:mainHeight,approximateUpstandM:up,windowRows:3,observedSides:3,glazedOpenings:portalFrames,archiveEntrances:0,owner};
}
const card=observedCard("perm-kondratovo-public-4071072825","Кондратово: общественный корпус на Школьной","Пермь / Кондратово / Школьная",
 "Обобщённый контур MapToGame, 9 м основной объём. Цветовые панели по общедоступным 2025–2026 панорамам; высота надстройки приблизительна.",lod=>{const s=new Survey(lod),f=draw(s,true);return s.model(f);});
export const public4071072825={source,cell:owner,bounds,card,place:(s:Survey,cell?:string)=>cell===undefined||cell===owner?draw(s):undefined};
