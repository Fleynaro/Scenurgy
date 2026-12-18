import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

export const kamskayaSilverPipeObservation={
 owner:"x1-z3",stations:[1759222495,1759222499,1691908153],
 shoulders:[[186.493,335.387],[183.968,343.876]],
 centreHeightM:4.02,lowM:.58,outerRadiusM:.124,fit:"horizontal dual bearing; height and section are approximate",
} as const;
const tau=Math.PI*2;
const sub=(a:XYZ,b:XYZ):XYZ=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const unit=(a:XYZ):XYZ=>{const n=Math.hypot(...a);return [a[0]/n,a[1]/n,a[2]/n];};
const interp=(a:XYZ,b:XYZ,t:number):XYZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const cross=(a:XYZ,b:XYZ):XYZ=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];

export function drawKamskayaSilverPipe(s:Survey){
 const p=kamskayaSilverPipeObservation,[a,b]=p.shoulders;
 const k="kondratovo.kamskaya.west-approach-pipe";
 const l=Math.hypot(b[0]-a[0],b[1]-a[1]),v:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],u:XZ=[v[1],-v[0]],ref:XYZ=[u[0],0,u[1]];
 const V=(o:XZ,t:number,y:number,d=0):XYZ=>[o[0]+v[0]*t+u[0]*d,y,o[1]+v[1]*t+u[1]*d];
 const roundSteps=s.lod==="near"?5:s.lod==="mid"?3:2;
 const tube=(i:number,offset:number)=>{
  const y=p.centreHeightM+i*.018,low=p.lowM+i*.018;
  const rough=[V(a,-9,low,offset),V(a,0,low,offset),V(a,0,y,offset),V(b,0,y,offset),V(b,0,low,offset),V(b,10.5,low,offset)];
  const points=[rough[0]!];
  for(let j=1;j<rough.length-1;j++){
   const A=rough[j-1]!,B=rough[j]!,C=rough[j+1]!;
   const L=interp(B,A,.27/Math.hypot(...sub(A,B))),R=interp(B,C,.27/Math.hypot(...sub(C,B)));
   for(let z=0;z<=roundSteps;z++){const t=z/roundSteps;points.push(interp(interp(L,B,t),interp(B,R,t),t));}
  }
  points.push(rough.at(-1)!);
  const ink:Ink=i?"fadedZincRoof":"zinc",count=s.lod==="near"?12:s.lod==="mid"?8:6;
  const rings=points.map((c,m)=>{
   const w=unit(sub(points[Math.min(m+1,points.length-1)]!,points[Math.max(m-1,0)]!)),t=cross(w,ref);
   return Array.from({length:count},(_,r)=>{
    const a=r*tau/count,S=Math.cos(a),C=Math.sin(a),n:XYZ=[ref[0]*S+t[0]*C,ref[1]*S+t[1]*C,ref[2]*S+t[2]*C];
    const radius=p.outerRadiusM-(i?.013:0);
    return {n,q:[c[0]+radius*n[0],c[1]+radius*n[1],c[2]+radius*n[2]] as XYZ};
   });
  });
  const part=k+".shell"+i;
  for(let j=1;j<rings.length;j++)for(let r=0;r<count;r++){
   const n=(r+1)%count,A=rings[j-1]![r]!,B=rings[j-1]![n]!,C=rings[j]![n]!,D=rings[j]![r]!;
   s.tri(part,"observedKamskayaGalvanizedPipeSkin",ink,A.q,B.q,C.q,A.n,[A.n,B.n,C.n]);
   s.tri(part,"observedKamskayaGalvanizedPipeSkin",ink,A.q,C.q,D.q,D.n,[A.n,C.n,D.n]);
  }
  // Caps only at the two documented ends of this displayed fragment.
  for(const [side,r] of [0,rings.length-1].entries()){
   const t:XYZ=[v[0]*(side?1:-1),0,v[1]*(side?1:-1)];
   for(let j=0;j<count;j++)s.tri(part+".extent","observedKamskayaPipeExtent",ink,points[r]!,rings[r]![j]!.q,rings[r]![(j+1)%count]!.q,t);
  }
 };
 tube(0,0);tube(1,.27);
 for(const [j,[pt,delta,end]] of ([[a,0,-7.3],[b,0,8.5]] as const).entries()){
  s.box(k+".upright"+j,"observedKamskayaPipeSupport","seamConcrete",V(pt,delta,2.01,.50),v,u,.095,4.02,.089);
  s.box(k+".pad"+j,"observedKamskayaPipeFooting","panelConcrete",V(pt,delta,.092,.50),v,u,.31,.16,.28);
  s.box(k+".low-cradle"+j,"observedKamskayaPipeSupport","seamConcrete",V(pt,end,.302,.13),v,u,.10,.55,.42);
 }
}
