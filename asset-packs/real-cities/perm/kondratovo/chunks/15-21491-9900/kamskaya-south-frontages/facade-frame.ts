import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

export type SourceShell={readonly walls:readonly (readonly number[])[];readonly tops:readonly (readonly number[])[];readonly plans:readonly (readonly number[])[]};

export function wallFrame(s:Survey,key:string,seg:readonly number[],origin:XZ){
 const [lo,hi,x,z,X,Z]=seg as readonly [number,number,number,number,number,number];
 const len=Math.hypot(X-x,Z-z),u:XZ=[(X-x)/len,(Z-z)/len],n:XZ=[u[1],-u[0]],normal:XYZ=[n[0],0,n[1]];
 const at=(t:number,y:number,d=0):XYZ=>[x+u[0]*t+n[0]*d-origin[0],y,z+u[1]*t+n[1]*d-origin[1]];
 const face=(name:string,kind:string,ink:Ink,a:number,b:number,y:number,Y:number,d=0)=>{
  if(b-a<.0001||Y-y<.0001)return;
  s.quad(key+"."+name,kind,ink,at(a,y,d),at(b,y,d),at(b,Y,d),at(a,Y,d),normal);
 };
 const inset=(name:string,ink:Ink,c:number,w:number,y:number,Y:number,frame:Ink="frame",bars=1)=>{
  const left=c-w/2,right=c+w/2;
  if(left<.01||right>len-.01)return;
  face(name+".frame","observedKamskayaGlazingFrame",frame,left,right,y,Y,.014);
  face(name+".pane","observedKamskayaGlazing",ink,left+.045,right-.045,y+.04,Y-.04,.023);
  if(s.lod==="near")for(let i=1;i<bars;i++){
   const t=left+w*i/bars;
   face(name+".mullion","observedKamskayaGlazingDivider",frame,t-.015,t+.015,y+.025,Y-.025,.032);
  }
 };
 return {len,u,n,normal,at,face,inset,lo,hi};
}

export function paintSourceShell(s:Survey,key:string,g:SourceShell,origin:XZ,count:number,cap:number,roof:Ink,
 wall:(f:ReturnType<typeof wallFrame>,index:number)=>void):boolean{
 if(g.walls.length!==count||!g.tops.length||g.plans.length||g.walls.some(([lo,hi])=>lo!==0||hi!==cap)||g.tops.some(([y])=>y!==cap))return false;
 for(const [i,seg] of g.walls.entries())wall(wallFrame(s,key+".wall"+i,seg,origin),i);
 // Keep every original roof triangle; the new finish is not a new layout layer.
 for(const tri of g.tops){
  const [y,a,z,b,Z,c,C]=tri as readonly [number,number,number,number,number,number,number];
  const p=(x:number,z:number):XYZ=>[x-origin[0],y,z-origin[1]];
  s.tri(key+".roof","archivedBuildingCap",roof,p(a,z),p(b,Z),p(c,C),[0,1,0]);
 }
 return true;
}
