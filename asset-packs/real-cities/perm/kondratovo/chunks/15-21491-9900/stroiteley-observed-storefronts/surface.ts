import type {Ink,Survey,XYZ,XZ} from "../../../../../construction/observed-model";
export type ShopWall=readonly[number,number,number,number,number,number];
export function shopWall(d:Survey,key:string,w:ShopWall,o:XZ){
 const [bottom,top,x,z,X,Z]=w,len=Math.hypot(X-x,Z-z),dx=(X-x)/len,dz=(Z-z)/len,normal:XYZ=[dz,0,-dx];
 const pt=(u:number,y:number,n=0):XYZ=>[x+dx*u+dz*n-o[0],y,z+dz*u-dx*n-o[1]];
 const rect=(tag:string,ink:Ink,a:number,b:number,h:number,H:number,n=0)=>{
  if(b-a>.005&&H-h>.005)d.quad(key+"."+tag,tag,ink,pt(a,h,n),pt(b,h,n),pt(b,H,n),pt(a,H,n),normal);
 };
 const glazed=(tag:string,a:number,b:number,h:number,H:number,frame:Ink)=>{
   rect(tag+"Frame",frame,a-.072,b+.072,h-.045,H+.05,.028);
   rect(tag+"Glazing","smokeGlass",a,b,h,H,.047);
   if(d.lod!=="far")rect(tag+"Mullion","shopCharcoal",(a+b)*.5-.026,(a+b)*.5+.026,h,H,.055);
 };
 return {len,bottom,top,pt,rect,glazed,normal};
}
