import type {Survey,XYZ,XZ,Ink} from "../construction/observed-model";
/** Reusable circular red-rimmed public speed-limit plate. The modelled site
 * supplies the pole, yaw, and displayed limit: do not repeat entire sign poles
 * when signs are stacked. Numerals are geometric, never a photo texture. */
export function publicSpeedLimit(d:Survey,id:string,x:number,z:number,yaw:number,height:number,limit:20){
 const a=yaw*Math.PI/180,n:XZ=[Math.sin(a),Math.cos(a)],t:XZ=[-Math.cos(a),Math.sin(a)],normal:XYZ=[n[0],0,n[1]];
 const p=(u:number,v:number,depth:number):XYZ=>[x+t[0]*u+n[0]*depth,height+v,z+t[1]*u+n[1]*depth];
 const N=d.lod==="near"?40:d.lod==="mid"?24:12;
 function face(name:string,ink:Ink,r:number,q:number,rev=false){for(let i=0;i<N;i++){const a=i*Math.PI*2/N,b=(i+1)*Math.PI*2/N;
  d.tri(id+"."+name,name,ink,p(0,0,q),p(Math.cos(a)*r,Math.sin(a)*r,q),p(Math.cos(b)*r,Math.sin(b)*r,q),rev?[-n[0],0,-n[1]]:normal);}}
 face("back","zinc",.305,-.026,true);face("outerRim","red",.305,.016);face("whiteField","white",.252,.020);
 if(d.lod==="far")return;
 // Near the plate a curved, non-LCD glyph reads better. Each glyph extends
 // across a planar face whose tangent is seen left-to-right from approaching traffic.
 const stroke=(name:string,points:readonly XZ[],thick:number)=>{
  for(let i=1;i<points.length;i++){const l=points[i-1]!,r=points[i]!,dx=r[0]-l[0],dy=r[1]-l[1],h=Math.hypot(dx,dy);if(!h)continue;
   const ex=-dy/h*thick/2,ey=dx/h*thick/2;d.quad(id+"."+name,"limitNumeral","black",
    p(l[0]+ex,l[1]+ey,.024),p(r[0]+ex,r[1]+ey,.024),p(r[0]-ex,r[1]-ey,.024),p(l[0]-ex,l[1]-ey,.024),normal);}};
 if(limit===20){
  stroke("digitTwo",[[-.154,.074],[-.146,.100],[-.124,.119],[-.089,.125],[-.058,.114],[-.040,.095],[-.035,.069],[-.039,.042],[-.064,.010],[-.106,-.035],[-.139,-.072],[-.154,-.103],[-.154,-.113],[-.029,-.113]],.029);
  const pts:XZ[]=[],cnt=d.lod==="near"?24:12;for(let i=0;i<=cnt;i++){const a=i*2*Math.PI/cnt;pts.push([.078+.057*Math.cos(a),.002+.120*Math.sin(a)]);}stroke("digitZero",pts,.029);
 }
}
