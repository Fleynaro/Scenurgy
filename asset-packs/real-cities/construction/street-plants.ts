import type {Survey,Ink,XYZ} from "./observed-model";
/** Shared plant drawing across geographic owners. One-off individual branches are illustrative, not surveyed. */
export function crown(d:Survey,id:string,ink:Ink,base:XYZ,rx:number,ry:number,rz:number,salt:number,groundCover=false){
 const sides=groundCover?(d.lod==="near"?8:6):d.lod==="near"?11:d.lod==="mid"?8:6,lats=groundCover?(d.lod==="near"?4:3):d.lod==="far"?4:6;
 const p=(i:number,j:number):XYZ=>{const theta=2*Math.PI*i/sides,phi=Math.PI*j/lats,rad=Math.sin(phi);
   const wobble=1+rad*(.09*Math.sin(3*theta+.6*salt+phi*2)+.066*Math.cos(5*theta+salt*.23-2*phi));
   return [base[0]+rad*rx*wobble*Math.cos(theta),base[1]+ry*Math.cos(phi)+.035*ry*rad*Math.sin(4*theta+salt),base[2]+rad*rz*wobble*Math.sin(theta)];};
 for(let j=0;j<lats;j++)for(let i=0;i<sides;i++){
   const a=p(i,j),b=p(i+1,j),c=p(i+1,j+1),e=p(i,j+1);
   const n:XYZ=[(a[0]+c[0])/2-base[0],(a[1]+c[1])/2-base[1],(a[2]+c[2])/2-base[2]];
   d.quad(id,"leafCluster",ink,a,b,c,e,n);
 }
}
export function bush(d:Survey,id:string,x:number,z:number,size:number,groundCover=false){
 const n=groundCover?(d.lod==="near"?4:d.lod==="mid"?3:2):d.lod==="near"?9:d.lod==="mid"?6:4;
 for(let i=0;i<n;i++){const a=i*2.4+size*.7,q=.34*size*(.6+.4*Math.sin(i+1)),cx=x+q*Math.cos(a),cz=z+q*Math.sin(a),cy=size*(.46+.15*Math.sin(i*1.72));
   if(d.lod!=="far"&&(!groundCover||d.lod==="near"))d.rod(id+".stem."+i,"shrubStem","bark",[x,.04,z],[cx,cy,cz],.019,.008);
   crown(d,id+".crown."+i,i%3===0?"leaf2":"leaf",[cx,cy,cz],size*.34,size*.40,size*.34,i+9,groundCover);}
}
