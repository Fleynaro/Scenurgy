import type {Survey,XYZ,Ink} from "../../../../../construction/observed-model";
import source from "./pine-verge.json";

export const pineVerge=source;
export const pineVergeCell="x5-z1";
const root="kondratovo.slobPines.";
const up:XYZ=[0,1,0];
const tint:readonly Ink[]=["leaf","leaf2","leaf3","canopyOlive"];
const unit=(seed:number)=>{const a=Math.sin(seed*41.779+9.272)*43758.5453;return a-Math.floor(a);};
const norm=(x:number,y:number,z:number):XYZ=>{const h=Math.hypot(x,y,z);return [x/h,y/h,z/h];};

/** A low-poly irregular ellipsoid with averaged normals across every lobe.
 * It remains opaque and fully procedural without broadleaf card silhouettes. */
function needleVolume(s:Survey,key:string,ink:Ink,mid:XYZ,size:XYZ,axis:number,seed:number){
 const sides=s.lod==="near"?7:s.lod==="mid"?6:5;
 const [x,y,z]=mid,[r,h,w]=size,ca=Math.cos(axis),sa=Math.sin(axis);
 const ring=(phase:number,dy:number,f:number)=>{
  const p:XYZ[]=[],n:XYZ[]=[];
  for(let i=0;i<sides;i++){
   const a=Math.PI*2*(i/sides+phase),dr=(.91+.18*unit(seed+i)),u=Math.cos(a)*dr,v=Math.sin(a)*dr;
   p.push([x+(ca*u*r-sa*v*w)*f,y+h*dy*(.91+.18*unit(seed+22+i)),z+(sa*u*r+ca*v*w)*f]);
   n.push(norm((ca*u/r-sa*v/w)*f,dy/h,(sa*u/r+ca*v/w)*f));
  }
  return {p,n};
 };
 const upper=ring(.24,.43,.85),lower=ring(.24,-.45,.79);
 const top:XYZ=[x+ca*r*.07,y+h,z+sa*r*.07],bottom:XYZ=[x-ca*r*.06,y-h,z-sa*r*.06];
 for(let i=0;i<sides;i++){
  const j=(i+1)%sides, a=upper.p[i]!,b=upper.p[j]!,c=lower.p[i]!,d=lower.p[j]!;
  const A=upper.n[i]!,B=upper.n[j]!,C=lower.n[i]!,D=lower.n[j]!;
  s.tri(key,"smallPineNeedleVolume",ink,top,a,b,A,[up,A,B]);
  s.tri(key,"smallPineNeedleVolume",ink,a,c,b,C,[A,C,B]);
  s.tri(key,"smallPineNeedleVolume",ink,b,c,d,D,[B,C,D]);
  s.tri(key,"smallPineNeedleVolume",ink,c,bottom,d,C,[C,[0,-1,0],D]);
 }
}

export function drawSlobodskayaPineVerge(s:Survey,cell?:string){
 if(cell&&cell!==pineVergeCell)return;
 for(const [tris,t,y,ink] of [[source.grass,"verge",.012,"roadsideTurf"],[source.duff,"needleLitter",.013,"soil"]] as const){
  const at=(p:readonly number[]):XYZ=>[p[0]!,y,p[1]!];
  for(const [a,b,c] of tris)s.tri(root+t,t,ink,at(a!),at(b!),at(c!),up);
 }
 for(const tree of source.stems){
  const x=tree.at[0]!,z=tree.at[1]!,H=tree.height,R=tree.radius,seed=tree.seed;
  const near=s.lod==="near",far=s.lod==="far",layers=near?8:far?4:6;
  const key=root+"pine"+seed,trunk=.022*H;
  s.rod(key+".trunk","rootedPineTrunk","bark",[x,.012,z],[x+.026*H,H-.13,z-.009*H],trunk,.023,near?7:5);
  for(let j=0;j<layers;j++){
   const f=j/(layers-1),y=H*(.15+.72*f);
   const maxReach=R*(.91-.63*f)*(.88+.12*Math.sin(f*Math.PI));
   const count=near?7:far?4:6;
   for(let k=0;k<count;k++){
    const n=seed+37*j+11*k,angle=Math.PI*2*(k/count+.096*j)+.53*(unit(n)-.5);
    const dx=Math.cos(angle),dz=Math.sin(angle),reach=maxReach*(.72+.28*unit(n+1));
    const Y=y+H*.096*(unit(n+2)-.5),hh=H*(.060+.025*unit(n+3));
    const ink=tint[Math.floor(unit(n+4)*tint.length)]!;
    const p=(u:number,h:number):XYZ=>[x+dx*reach*u,h,z+dz*reach*u];
    needleVolume(s,key+".needles",ink,p(.65,Y),[reach*.37,hh,reach*.24],angle,n);
    if(near&&j<7&&k%3!==1){
     const u=.47+.12*unit(n+5),shift=.12*reach*(k%2?1:-1);
     needleVolume(s,key+".sprigs",tint[(k+j+2)%tint.length]!,[x+dx*reach*u-dz*shift,Y+hh*.53,z+dz*reach*u+dx*shift],
       [reach*.30,hh*.68,reach*.15],angle+.4*(k%2?1:-1),n+41);
     if(j<5&&k%3===0)s.rod(key+".limb","attachedPineLimb","bark",p(.015,Y-.15),p(.55,Y-.02),.030,.013,4);
    }
   }
   const r=maxReach*.45;
   needleVolume(s,key+".inner","leaf",[x+.010*H,y,z-.006*H],[r,H*.11,r*.93],j*.25,seed+7*j);
  }
  needleVolume(s,key+".leader","leaf2",[x+.025*H,.915*H,z-.009*H],[R*.17,H*.085,R*.15],.31,seed+819);
 }
}
