import { Survey, type Ink, type XZ, type XYZ } from "../../../../../construction/observed-model";
export const y0=.086;
export const up:XYZ=[0,1,0];
export const at=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
export const norm=(a:XZ,b:XZ):XZ=>{const x=b[0]-a[0],z=b[1]-a[1],l=Math.hypot(x,z);return[x/l,z/l];};
export const bar=(s:Survey,id:string,kind:string,ink:Ink,a:XYZ,b:XYZ,r:number)=>s.rod(id,kind,ink,a,b,r,r,s.lod==="near"?7:s.lod==="mid"?5:4);
/** A measured start/end vector controls each chute, not the global axis of the street.
 * Rise-to-run is approximate; the flared toe, pitched run and exit remain discrete at all LOD. */
export function slide(s:Survey,id:string,head:XZ,toe:XZ,height:number){
 const a=norm(head,toe),n:XZ=[-a[1],a[0]],l=Math.hypot(toe[0]-head[0],toe[1]-head[1]);
 const P=(u:number,v:number,h:number):XYZ=>[head[0]+u*a[0]+v*n[0],h,head[1]+u*a[1]+v*n[1]];
 const rail=(name:string,ink:Ink,i:number,v:number,h:number,j:number,z:number,k:number,r:number)=>bar(s,id+"."+name,"playSlideHardware",ink,P(i,v,h),P(j,z,k),r);
 s.box(id+".deck","playSlideDeck","red",P(-.18,0,height-.035),a,n,.49,.08,.65);
 for(const side of [-1,1]){
  const v=side*.29;
  rail("deckSupport","red",-.30,v,y0,-.30,v,height+.34,.034);
  const x=-1.05;rail("ladderString","red",x,v,y0,-.35,v,height+.18,.034);
  rail("platformRail","blue",-.41,v,height+.27,.04,v,height+.27,.031);
  if(s.lod!=="far")rail("frontGrip","red",.04,v,height-.04,.04,v,height+.27,.024);
 }
 for(let i=1;i<=(s.lod==="far"?2:4);i++){
  const t=i/(s.lod==="far"?3:5),u=-1.05+.71*t; rail("ladderRung","blue",u,-.28,y0+(height-y0)*t,u,.28,y0+(height-y0)*t,.036);
 }
 const path=[[0,height],[.12*l,height-.055],[.71*l,.40],[.89*l,.235],[l,.215]];
 for(let i=0;i<path.length-1;i++){const [x,h]=path[i]!,[xx,hh]=path[i+1]!;const w=.238;
  s.quad(id+".blueChute","slideBed","blue",P(x!,-w,h!),P(xx!,-w,hh!),P(xx!,w,hh!),P(x!,w,h!),up);
  for(const sign of [-1,1]){const v=w*sign,he=i===0?.34:.105,end=i===0?.18:(i===3?.055:.105);
   const p=P(x!,v,h!-.012),q=P(xx!,v,hh!-.012),b=P(xx!,v,hh!+end),t=P(x!,v,h!+he);
   const normal:XYZ=[n[0]*sign,0,n[1]*sign],rev:XYZ=[-normal[0],0,-normal[2]];
   s.quad(id+".paintedCheeks","slideSidePanel","yellow",p,q,b,t,normal);s.quad(id+".paintedCheeks","slideSidePanel","yellow",t,b,q,p,rev);}
 }
 if(s.lod!=="far")rail("toeLeg","darkBlue",l-.11,0,y0,l-.11,0,.24,.036);
}

