import {Survey,type Ink,type XYZ,type XZ,observedCard} from "../construction/observed-model";
import {roadSign} from "./public-street-signs";

export interface SignalPose {
 east:number;north:number;vehicleYaw:number;pedestrianYaw:number;signHeight:number;greenHeight:number;pedRedHeight:number;
}
/** A physical street signal. Bearings are clockwise from geographic north to the visible face.
 * The captured phase is a still visual reference, not a controller, live timing or inferred traffic rule. */
export interface SignalPoleOptions {reverseVehicle?:boolean;}
export function trafficCrossingPole(d:Survey,id:string,p:SignalPose,standalone=false,options:SignalPoleOptions={}){
 const {east:e,north:n,vehicleYaw:v,pedestrianYaw:g}=p;
 const dir=(a:number):XZ=>[Math.sin(a*Math.PI/180),Math.cos(a*Math.PI/180)];
 const facing=dir(v),tangent:XZ=[facing[1],-facing[0]];
 const base=(u:number,h:number,w:number):XYZ=>[e+u*tangent[0]+w*facing[0],h,n+u*tangent[1]+w*facing[1]];
 d.rod(id+".mast","signalPole","zinc",[e,0,n],[e,p.signHeight+.62,n],.068,.048);
 if(d.lod!=="far")d.rod(id+".shoe","signalPoleSleeve","shopCharcoal",[e,.01,n],[e,.39,n],.08,.068);
 const face=(suffix:string,a:number,h:number,col:Ink,offX:number,offZ:number,hood:boolean)=>{
  const f=dir(a),side:XZ=[f[1],-f[0]];
  const point=(u:number,y:number,w:number):XYZ=>[e+offX+u*side[0]+w*f[0],y,n+offZ+u*side[1]+w*f[1]];
  const segments=d.lod==="near"?18:d.lod==="mid"?12:8,rad=.096;
  // A recessed circular optic behind an open, approximately semicircular anti-glare visor.
  for(let i=0;i<segments;i++){
   const a0=i*2*Math.PI/segments,a1=(i+1)*2*Math.PI/segments;
   const ring=(a:number,w:number):XYZ=>point(Math.cos(a)*rad,h+Math.sin(a)*rad,w);
   d.tri(id+suffix+".lens","signalLens",col,point(0,h,.145),ring(a0,.142),ring(a1,.142),[f[0],0,f[1]]);
   if(hood&&d.lod!=="far"&&i<segments/2){
    const edge=(a:number,w:number):XYZ=>point(.116*Math.cos(a),h+.116*Math.sin(a),w);
    d.quad(id+suffix+".hood","signalVisor","black",edge(a0,.124),edge(a1,.124),edge(a1,.245),edge(a0,.245),[side[0]*Math.cos(a0),Math.sin(a0),side[1]*Math.cos(a0)]);
   }
  }
 };
 const bank=(s:string,a:number,heights:number[],cols:Ink[],dx:number,dz:number)=>{
  const f=dir(a),side:XZ=[f[1],-f[0]],lo=Math.min(...heights),hi=Math.max(...heights),cy=(lo+hi)/2;
  d.box(id+s+".housing","signalHousing","shopCharcoal",[e+dx,cy,n+dz],side,f,.286,hi-lo+.276,.248);
  if(d.lod!=="far")d.rod(id+s+".bracket","signalBracket","zinc",[e,cy,n],[e+dx,cy,n+dz],.028);
  heights.forEach((h,i)=>face(s+"."+i,a,h,cols[i]!,dx,dz,true));
 };
 const carOff=base(-.205,0,.015);bank(".vehicles",v,[p.greenHeight+.51,p.greenHeight+.255,p.greenHeight],["glass2","glass2","signalLampGreen"],carOff[0]-e,carOff[2]-n);
 // Both approach directions can share a mast. Keep existing single-head
 // snapshots byte-for-byte identical unless the site explicitly requests
 // its observed second physical vehicle bank.
 if(options.reverseVehicle){const other=base(-.205,0,-.20);bank(".reverseVehicles",v+180,[p.greenHeight+.51,p.greenHeight+.255,p.greenHeight],["glass2","glass2","signalLampGreen"],other[0]-e,other[2]-n);}
 const pedOff=base(.17,0,-.09);bank(".pedestrians",g,[p.pedRedHeight,p.pedRedHeight-.235],["signalLampRed","glass2"],pedOff[0]-e,pedOff[2]-n);
 for(const [tag,angle] of [["inbound",v],["outbound",v+180]] as const){
  const f=dir(angle);
  roadSign(d,id+".sign."+tag,"crossing",e+.061*f[0],n+.061*f[1],angle,false,p.signHeight,standalone?"standalone":"survey");
 }
}
export const signalCard=observedCard("ru-signal-pedestrian-pole","Светофор · переход на одной стойке","Общие / Дорожные знаки",
 "Трёхсекционный транспортный светофор и отдельный пешеходный блок. Козырьки и щиты построены из геометрии, без фотографий. Показана статическая фаза.",lod=>{
 const d=new Survey(lod);trafficCrossingPole(d,"streetSignal",{east:0,north:0,vehicleYaw:0,pedestrianYaw:-90,greenHeight:3.02,pedRedHeight:2.52,signHeight:4.28},true);return d.model();
});
