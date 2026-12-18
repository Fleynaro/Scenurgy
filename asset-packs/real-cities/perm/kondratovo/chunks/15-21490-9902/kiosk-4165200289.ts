import {Survey,observedCard,type XYZ,type XZ,type Ink} from "../../../../construction/observed-model";
import ownSource from "./kiosk-4165200289.source.json";import type {ArchiveBuilding} from "../../area/types";
export const kioskSource="4165200289";
const group=ownSource as unknown as ArchiveBuilding;
const part=group.parts[0]!,poly=part.polys[0]!,foot=poly.rings[0]!.map(([x,z])=>[x/100,z/100] as XZ);
const cx=foot.reduce((v,p)=>v+p[0],0)/foot.length,cz=foot.reduce((v,p)=>v+p[1],0)/foot.length;
const base=.126;
/** Contact edges visible in the two opposing public street views. Ground rays are estimates with
 * an assumed 2.2m camera, NOT surveyed HD curbs. The west end under parked vehicles is not extended.
 * This low independent paver item lies beside the street, under the identified historic object. */
export const kioskForecourt:XZ[]=[[-5.30,-40.96],[-5.10,-41.19],[-5.96,-49.44],[-6.25,-52.36],[-6.53,-52.62],[-11.74,-52.14],[-12.27,-51.65],[-12.40,-41.66],[-12.08,-41.30]];
export function drawKiosk(d:Survey,mode:"archive"|"panorama"="panorama",center=false){
 const tag="kondratovo.fixture"+kioskSource,H=mode==="archive"?part.h!:4.22,ox=center?cx:0,oz=center?cz:0;
 const point=(p:XZ,y:number):XYZ=>[p[0]-ox,y,p[1]-oz];
 const y=(fraction:number)=>(H-base)*fraction+base;
 const padCenter:XZ=[-8.7,-46.8], up:XYZ=[0,1,0];
 for(const [i,a] of kioskForecourt.entries()){
  const b=kioskForecourt[(i+1)%kioskForecourt.length]!;
  d.tri(tag+".paverTop","streetPaverIsland","courtyardPaver",point(padCenter,base),point(a,base),point(b,base),up);
  d.quad(tag+".paverCurb","curbFace","stone",point(a,.012),point(b,.012),point(b,base),point(a,base),[(a[0]+b[0])/2-padCenter[0],0,(a[1]+b[1])/2-padCenter[1]]);
 }
 const interp=(a:XZ,b:XZ,u:number):XZ=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u];
 for(const [i,a] of foot.entries()){
  const b=foot[(i+1)%foot.length]!,stag=tag+".side"+i;
  const outward:XYZ=[(a[0]+b[0])/2-cx,0,(a[1]+b[1])/2-cz];
  const ringPt=(p:XZ,scale:number,height:number):XYZ=>[cx+(p[0]-cx)*scale-ox,height,cz+(p[1]-cz)*scale-oz];
  const band=(label:string,kind:string,ink:Ink,s1:number,s2:number,low:number,high:number,u=0,v=1)=>{
   const A=interp(a,b,u),B=interp(a,b,v);
   d.quad(stag+"."+label,kind,ink,ringPt(A,s1,y(low)),ringPt(B,s1,y(low)),ringPt(B,s2,y(high)),ringPt(A,s2,y(high)),outward);
  };
  // Distinct buff shutters/composite service panels, matte enamel housing and dark separated upper
  // drum. Real stable footprint is the lower cabinet; only the observed cap projects over it.
  band("toe","plinth","black",.96,1,.00,.025);
  band("cabinet","shutterPanel","shutterBuff",1,1,.025,.615);
  if(d.lod!=="far"){
   band("edge","metalSeam","zinc",1.017,1.017,.04,.608,.005,.065);
   if(d.lod==="near")for(let k=1;k<5;k++)band("flute"+k,"panelFlute","shutterJoint",1.012,1.012,.045,.599,k/5,k/5+.014);
  }
  band("shoulder","waistRim","black",1,1.085,.615,.633);
  band("topShell","drum","blankDrum",1.085,1.085,.633,.967);
  band("cap","cappedLip","black",1.085,1.10,.967,1);
  d.tri(tag+".roof","roof","zinc",[cx-ox,H,cz-oz],ringPt(a,1.10,H),ringPt(b,1.10,H),up);
 }
 return {sourceGroup:kioskSource,recordedFootprintVertices:foot.length,archiveHeightM:part.h!,visualTopM:H,
  roofEvidence:"two opposing public street stations; approximate 4.22 m high, visual interval 3.9–4.5 m",
  estimatedPad:"visible street pavers",groundEvidence:"visible paver edges at public street stations, not a surveyed footprint",heightMode:mode};
}
export const kioskCard=observedCard("perm-kondratovo-karl-marx-4165200289","Карла Маркса · уличная тумба на плитке","Пермь / Кондратово / Уличные объекты","Отдельный уличный объект на приподнятом островке. Огибающая взята из карты; детали наружных панелей проверены по трём панорамам.",lod=>{const d=new Survey(lod);return d.model(drawKiosk(d,"panorama",true));});
