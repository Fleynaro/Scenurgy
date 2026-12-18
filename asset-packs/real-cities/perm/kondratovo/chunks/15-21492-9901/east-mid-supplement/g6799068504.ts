import source from "./g6799068504.json";
import {archiveOwner} from "./source-shell";
import {Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";

const original=archiveOwner(source);
/** The brown timber surround and dark rim line up at the existing 3m source
 * shell from two opposing close public views. Neither the access nor the
 * structure's function is claimed; panels remain a continuous exterior. */
export const utility6799068504Evidence={
 sourceId:source.id,owner:"x10-z9",
 date:"2026-09-15",
 images:["1408513200_648910907_23_1788417878","1408516452_648912503_23_1788417914"],
 interpretation:"warm timber slats, black steel trim; no access inferred",
} as const;
const shape=source.parts[0]!.polys[0]!,ring=shape.rings[0]!,roof=shape.roof,part=source.parts[0]!;
const xy=(p:number[]):XZ=>[p[0]!/100,p[1]!/100];
const E=ring.map(p=>xy(p)[0]),N=ring.map(p=>xy(p)[1]),cx=(Math.min(...E)+Math.max(...E))/2,cz=(Math.min(...N)+Math.max(...N))/2;
const orient=Math.sign(ring.reduce((d,a,i)=>{const b=ring[(i+1)%ring.length]!;return d+a[0]!*b[1]!-b[0]!*a[1]!;},0));
const root="archiveEastMid."+source.id+"."+part.id+".0.";
function draw(s:Survey,local=false){
 const v=(p:XZ,y:number):XYZ=>[p[0]-(local?cx:0),y,p[1]-(local?cz:0)];
 for(let i=0;i<roof.length;i+=3)s.tri(root+"roof","archiveRoof","weatheredAnthraciteRoof",
  v(xy(ring[roof[i]!]!),part.h),v(xy(ring[roof[i+1]!]!),part.h),v(xy(ring[roof[i+2]!]!),part.h),[0,1,0]);
 for(const [i,p0] of ring.entries()){
  const a=xy(p0),b=xy(ring[(i+1)%ring.length]!),D=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/D,dz=(b[1]-a[1])/D;
  const n:XYZ=[orient*dz,0,-orient*dx],pt=(u:number,y:number):XYZ=>v([a[0]+u*dx,a[1]+u*dz],y);
  const rect=(u:number,w:number,y0:number,y1:number,ink:Ink,kind:string)=>{
   if(w-u<.0002||y1-y0<.0002)return;
   s.quad(root+"wall0."+i+"."+kind,kind,ink,pt(u,y0),pt(w,y0),pt(w,y1),pt(u,y1),n);
  };
  // No geometry protrudes beyond the archive plane; the larch and metal are
  // separate procedural materials and vertical dark joins, not scanned imagery.
  rect(0,D,part.minH,.065,"shopCharcoal","observedKioskBase");
  rect(0,D,part.h-.066,part.h,"shopCharcoal","observedKioskRim");
  const near=s.lod==="near",frame=Math.min(D*.026,.057);
  rect(0,frame,.065,part.h-.066,"black","observedKioskSteelCorner");
  rect(D-frame,D,.065,part.h-.066,"black","observedKioskSteelCorner");
  if(s.lod==="far")rect(frame,D-frame,.065,part.h-.066,"observedLarch","observedKioskTimberPanel");
  else{
   const bays=Math.max(2,Math.round((D-2*frame)/(near?.119:.36))),step=(D-2*frame)/bays;
   for(let j=0;j<bays;j++){
    const u=frame+j*step,g=j===bays-1?0:near?.013:.018;
    rect(u,u+step-g,.065,part.h-.066,(j+i*5)%9===3?"observedLarchPale":"observedLarch","observedKioskTimberSlat");
    rect(u+step-g,u+step,.065,part.h-.066,"shopWalnut","observedKioskSlatJoin");
   }
  }
 }
 return {sourceGroup:source.id,sourcePartCount:1,maxHeightM:part.h,sourceFrame:"perm-kondratovo-enu-v1",
  sourceEntranceCount:0,modeledEntrances:0,modeledWindows:0,evidence:"source shell and visible timber finish; no access inferred"};
}
const card={...original.card,build:(params:Parameters<typeof original.card.build>[0])=>{
 const s=new Survey(params.lod==="far"?"far":params.lod==="mid"?"mid":"near");return s.model(draw(s,true));
}};
export const owner={card,place:(s:Survey,mode:"panorama"|"archive"="panorama",detail=true)=>
 mode==="archive"||!detail?original.place(s,mode,detail):draw(s)};
