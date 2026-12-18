import type {Ink,Survey,XZ,XYZ} from "../construction/observed-model";

/** Reusable pedestrian-facing road flag. The painted bus silhouette has no
 * route number, live schedule or regulatory information. Coordinates in ENU. */
export function busStopFlag(d:Survey,id:string,p:XZ,yaw:number,base:number,top=2.61){
 const a=yaw*Math.PI/180,front:XZ=[Math.sin(a),Math.cos(a)],across:XZ=[-front[1],front[0]];
 const point=(u:number,h:number,n:number):XYZ=>[p[0]+u*across[0]+n*front[0],h,p[1]+u*across[1]+n*front[1]];
 d.rod(id+".post","busStopSignPost","zinc",point(0,base,-.042),point(0,top+.05,-.042),.028);
 d.box(id+".plate","busStopFlag","blue",point(0,top-.27,0),across,front,.437,.558,.035);
 const rect=(key:string,ink:Ink,u:number,h:number,w:number,b:number,offset:number)=>{
  const p=(U:number,H:number)=>point(u+.5*w*U,h+.5*b*H,offset);
  d.quad(id+"."+key,"busStopPictogram",ink,p(-1,-1),p(1,-1),p(1,1),p(-1,1),[front[0],0,front[1]]);
 };
 rect("panel","white",0,top-.259,.317,.286,.020);
 rect("bus","black",0,top-.256,.258,.146,.022);
 rect("glass","white",.013,top-.235,.191,.051,.024);
 for(const side of [-1,1])rect("wheel."+String(side+1),"black",side*.076,top-.338,.064,.037,.022);
}
