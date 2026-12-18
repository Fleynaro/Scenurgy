import type {Survey,XYZ,Ink} from "../../../../../../construction/observed-model";
import type {CrownKnot} from "../../../../../../construction/foliage-envelope";

/** Grow one continuous canopy rather than a row of identical upright ovals.
 * @param d Native renderer accumulator. @param key Semantic name.
 * @param knots Street-triangulated median line in ENU; widths and vertical bounds
 * refer to one overlapping stand, not fabricated tree trunks.
 * @param low Use the darker palette for shaded lower growth. */
export function drawScreen(d:Survey,key:string,knots:readonly CrownKnot[],low:boolean){
  const n=d.lod==="near"?29:d.lod==="mid"?17:10,k=d.lod==="near"?16:d.lod==="mid"?12:8;
  const noise=(v:number)=>{const a=Math.sin(v*27.83+9.13)*13897;return a-Math.floor(a);};
  const vertex=(t:number,a:number)=>{
    const u=t*(knots.length-1),i=Math.min(knots.length-2,Math.floor(u)),f=u-i,A=knots[i]!,B=knots[i+1]!;
    const mix=(j:0|1|2|3|4)=>A[j]+f*(B[j]-A[j]);
    const dx=B[0]-A[0],dz=B[1]-A[1],len=Math.hypot(dx,dz),nx=-dz/len,nz=dx/len;
    // A broad crown tapers only at its outer ends, not each metre along it.
    const tip=Math.sqrt(Math.min(1,Math.max(0,Math.sin(t*Math.PI)*4.3)));
    const round=1+.09*Math.sin(11.9*t+2.7*a)+.055*Math.cos(21.3*t-4*a)+.05*Math.sin(72*t+3*a);
    const side=tip*mix(2)*round*Math.cos(a),normal:XYZ=[nx*Math.cos(a),Math.sin(a),nz*Math.cos(a)];
    const base=mix(4),top=mix(3),h=base+(top-base)*(.49+.48*tip*Math.sin(a)*round);
    return {p:[mix(0)+nx*side,Math.max(.085,h),mix(1)+nz*side] as XYZ,normal,nx,nz,dx:dx/len,dz:dz/len};
  };
  const pigment=(t:number,a:number):Ink=>low?(Math.sin(t*21+Math.cos(a))>.4?"canopyOlive":"canopyCool"):
    (Math.sin(t*13+.7*Math.sin(a))+.41*Math.cos(a*2.7)>.24?"canopyFadedOchre":"canopyOlive");
  // Base skin uses smooth radial normals, while small external sprays break its outline.
  for(let i=0;i<n;i++)for(let j=0;j<k;j++){
    const a=2*Math.PI*j/k,b=2*Math.PI*(j+1)/k,t=i/n,v=(i+1)/n,
      A=vertex(t,a),B=vertex(v,a),C=vertex(v,b),D=vertex(t,b),M=vertex((t+v)/2,(a+b)/2),
      ink=pigment((t+v)/2,(a+b)/2);
    if(i>0)d.tri(key,"observedCrownEnvelope",ink,A.p,C.p,D.p,M.normal,[A.normal,C.normal,D.normal]);
    if(i<n-1)d.tri(key,"observedCrownEnvelope",ink,A.p,B.p,C.p,M.normal,[A.normal,B.normal,C.normal]);
  }
  const sprays=d.lod==="near"?(low?180:630):d.lod==="mid"?(low?54:160):0;
  for(let i=0;i<sprays;i++){
    const t=.017+.966*noise(i+31),a=2*Math.PI*noise(i+91),v=vertex(t,a),p=v.p,o=v.normal;
    const r=(low?.09:.14)+noise(i+537)*(low?.095:.15), length=low?.32:.64;
    for(let j=0;j<3;j++){
      const sign=j%2===0?1:-1,w=r*(.45+.43*noise(i*3+j+84));
      const q=(along:number,side:number,out:number):XYZ=>[
        p[0]+v.dx*along-v.nx*Math.sin(a)*side+o[0]*out,
        Math.max(.025,p[1]+Math.cos(a)*side+o[1]*out),p[2]+v.dz*along-v.nz*Math.sin(a)*side+o[2]*out];
      const extension=length*(.33+.67*noise(i+537))*(j+1)/3;const uv=r*(j-1)*.52,tip=q(uv+1.45*w,sign*w*.7,w*1.2+extension);
      d.quad(key+".sprays","observedFoliageEdge",low?"canopyOlive":noise(i+872)>.63?"canopyOchreLight":"canopyLeafTip",
        q(uv,0,.03+extension*.56),q(uv+.62*w,sign*w*.38+w*.37,w*.58+extension*.78),tip,q(uv+.59*w,sign*w*.37-w*.33,w*.64+extension*.78),o);
    }
  }
}
