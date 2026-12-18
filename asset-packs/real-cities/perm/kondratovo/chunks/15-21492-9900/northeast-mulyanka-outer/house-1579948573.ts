import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {ownerCell,drawSourceEnvelope} from "./geometry";
import source from "./source.json";

const id="1579948573";
const mainId="1579955873";
const annexId="6986142090";
const parts=source.groups[id];
const main=parts.find(p=>p.src.partId===mainId)!;
const annex=parts.find(p=>p.src.partId===annexId)!;
const eave=4.52;
const cap=main.h;
const up:XYZ=[0,1,0];
export const archiveHouse1579948573Evidence={
 owner:id,part:mainId,tile:"15/21492/9900",index:691,edge:2,
 facade:"2025-09-15:1408514069_648831372_23_1758788366",
 roof:"2025-09-15:1408515232_648828979_23_1758788358",
 annex:annexId,eaveEstimateM:eave,archiveMaximumM:cap,
} as const;

const pos=(p:readonly number[],y:number):XYZ=>[p[0]!,y,p[1]!];
const mid=(a:readonly number[],b:readonly number[]):XZ=>[(a[0]!+b[0]!)*.5,(a[1]!+b[1]!)*.5];
const between=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];

/** Use a confirmed blind masonry face and hip roof on the existing exact
 * parcel. Eave and pitch are estimates inside the original six-metre limit.
 * Neither the fence nor property access is authored from these photographs. */
export function block1579948573(d:Survey,cell?:string):boolean{
 if(cell!==undefined&&cell!==ownerCell(id))return false;
 if(d.wholeDistrictPreview)return drawSourceEnvelope(d,id,"baseGray",cell,false);
 const ring=main.rings[0]!;
 if(ring.length!==4||cap!==6||main.rings.length!==1)return drawSourceEnvelope(d,id,"baseGray",cell);
 const points=[...ring] as [number[],number[],number[],number[]];
 const [a,b,c,e]=points,lo=mid(a,b),hi=mid(c,e);
 const r0=pos(between(lo,hi,.255),cap),r1=pos(between(lo,hi,.745),cap);
 const [A,B,C,E]=points.map(v=>pos(v,eave)) as [XYZ,XYZ,XYZ,XYZ];
 const prefix="kondratovo.mulyanka."+id+"."+mainId;
 d.tri(prefix+".roof.short0","verifiedHipRoof","weatheredAnthraciteRoof",A,B,r0,up);
 d.quad(prefix+".roof.long0","verifiedHipRoof","weatheredAnthraciteRoof",B,C,r1,r0,up);
 d.tri(prefix+".roof.short1","verifiedHipRoof","weatheredAnthraciteRoof",C,E,r1,up);
 d.quad(prefix+".roof.long1","verifiedHipRoof","weatheredAnthraciteRoof",E,A,r0,r1,up);
 const shell=(key:string,ring:readonly (readonly number[])[],h:number,photo:boolean)=>{
   const winding=Math.sign(ring.reduce((s,p,i)=>{const a=ring[(i+1)%ring.length]!;return s+p[0]!*a[1]!-p[1]!*a[0]!;},0));
   for(const [i,a] of ring.entries()){
    const b=ring[(i+1)%ring.length]!,dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,L=Math.hypot(dx,dz);
    if(L<.001)continue;
    const n:XYZ=[winding*dz/L,0,-winding*dx/L],part=key+".facade."+i;
    const fill=(tag:string,surface:string,ink:Ink,lo:number,hi:number)=>d.quad(part+tag,surface,ink,pos(a,lo),pos(b,lo),pos(b,hi),pos(a,hi),n);
    if(photo&&i===2){
      fill(".base","neutralHiddenBase","baseGray",0,.86);
      fill(".seenMasonry","seenBlindMasonry","warmBand",.86,h-.11);
      fill(".eave","seenGraphiteEave","weatheredAnthraciteRoof",h-.11,h);
    }else fill("","neutralUnconfirmedWall","baseGray",0,h);
   }
 };
 shell(prefix,ring,eave,true);
 const attach="kondratovo.mulyanka."+id+"."+annexId;
 for(const t of annex.roof)d.tri(attach+".roof","sourceRoof","roof",pos(t[0]!,annex.h),pos(t[1]!,annex.h),pos(t[2]!,annex.h),up);
 for(const p of annex.rings)shell(attach,p,annex.h,false);
 return true;
}
