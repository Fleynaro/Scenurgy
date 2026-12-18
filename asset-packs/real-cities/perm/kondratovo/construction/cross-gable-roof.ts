import type {Ink,Survey,XZ,XYZ} from "../../../construction/observed-model";
import type {GableRoof} from "./gable-roof";
type Plane=(p:XZ)=>number;
const epsilon=1e-7;
const lerp=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
function clip(poly:readonly XZ[],plane:Plane){
 const out:XZ[]=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i]!,b=poly[(i+1)%poly.length]!,x=plane(a),y=plane(b);
  if(x>=-epsilon)out.push(a);
  if(x*y<-epsilon*epsilon)out.push(lerp(a,b,x/(x-y)));
 }
 return out;
}
/** Piecewise-plano roof projected over actual archived triangles. The front
 * gable merges into the larger hip: no second overlapping mesh or z-fighting
 * through the same plane. All valleys stop within the original XY boundary. */
export function crossroadsRoof(p:GableRoof,outline:readonly XZ[],id:string,d:Survey){
 const wing=p.crossWing;
 if(!wing||new Set(p.stationIds).size<2||wing.peakM<=p.eaveM||wing.peakM>=p.ridgeM)
  throw Error("Missing evidence or invalid crossing roof "+id);
 const n=p.across,t=[-n[1],n[0]] as const;
 if(Math.abs(Math.hypot(...n)-1)>.001)throw Error("Bad roof axes");
 const f=(u:XZ,w:XZ)=>u[0]*w[0]+u[1]*w[1],u=(w:XZ)=>f(n,w),v=(w:XZ)=>f(t,w);
 const u0=Math.min(...outline.map(u)),u1=Math.max(...outline.map(u)),v0=Math.min(...outline.map(v)),v1=Math.max(...outline.map(v));
 const hu=(u1-u0)/2, end=Math.min(wing.mainHipRunM,(v1-v0)*.46),rise=p.ridgeM-p.eaveM,top=p.eaveM;
 if(hu<.3||end<.3||wing.halfWidthM<.5||wing.center<.12||wing.center>.88)throw Error("Bad roof span");
 const a=v0+wing.center*(v1-v0),ww=wing.halfWidthM,wr=wing.peakM-top;
 const terms=(planes:readonly Plane[],h:number)=>planes.map(fn=>(w:XZ)=>top+fn(w)*h);
 const main=terms([(w)=>(u(w)-u0)/hu,(w)=>(u1-u(w))/hu,
   (w)=>(v(w)-v0)/end,(w)=>(v1-v(w))/end],rise);
 const cross=terms([(w)=>1+(v(w)-a)/ww,(w)=>1+(a-v(w))/ww,
   (w)=>((u(w)-u0)/(u1-u0)-.34)/.30],wr);
 const all=[...main,...cross], min=(arr:readonly Plane[],w:XZ)=>Math.min(...arr.map(f=>f(w)));
 const height=(w:XZ)=>Math.max(min(main,w),min(cross,w));
 const point=(w:XZ,y:number):XYZ=>[w[0],y,w[1]];
 const fill=(poly:readonly XZ[],fn:Plane)=>{const pts=poly.map(w=>point(w,fn(w)));
  for(let i=2;i<pts.length;i++)d.tri(id+".roof","crossGableRoof",p.material,pts[0]!,pts[i-1]!,pts[i]!,[0,1,0]);};
 function slope(a:readonly XZ[]){
  for(const m of main){
   let base=a;
   for(const b of main)if(b!==m)base=clip(base,w=>b(w)-m(w));
   // Split into disjoint spans where at least one cross-wing plane is
   // below the primary roof, and the remaining region where the wing wins.
   let remainder=base;
   for(const c of cross){fill(clip(remainder,w=>m(w)-c(w)),m); remainder=clip(remainder,w=>c(w)-m(w));}
   for(const c of cross){
    let selected=remainder;
    for(const e of cross)if(e!==c)selected=clip(selected,w=>e(w)-c(w));
    fill(selected,c);
   }
  }
 }
 function wall(face:string,a0:XZ,b:XZ,ink:Ink,normal:XYZ){
   const cuts=[0,1];
   for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
    const g=all[i]!,h=all[j]!,a1=g(a0)-h(a0),b1=g(b)-h(b);
    if(a1*b1<-epsilon*epsilon)cuts.push(a1/(a1-b1));
   }
   const pts=cuts.sort((a,b)=>a-b).filter((x,i,arr)=>i===0||x-arr[i-1]!>epsilon).map(x=>lerp(a0,b,x));
   for(let i=1;i<pts.length;i++){
     const x=pts[i-1]!,y=pts[i]!;
     d.quad(face,"crossGableInfill",ink,point(x,top),point(y,top),point(y,height(y)),point(x,height(x)),normal);
   }
   // The one visible rounded aperture is on the street gable only. Its
   // boundary is clipped by the actual closure, not a floating front plate.
   if(!p.crossWing?.roundedLight||normal[0]*n[0]+normal[2]*n[1]<.77)return;
   const va=v(a0),vb=v(b),s=(a-va)/(vb-va);
   if(s<.13||s>.87||!Number.isFinite(s))return;
   const L=Math.hypot(b[0]-a0[0],b[1]-a0[1]),radius=Math.min(.59,L*.15);
   const ab=(x:number)=>lerp(a0,b,s+x/L),base=top+.21;
   const centreTop=Math.min(height(ab(-radius)),height(ab(radius)),height(ab(0)));
   if(centreTop-base<1.17)return;
   const dy=(centreTop-base)*.95,archBase=base+dy*.48;
   const at=(x:number,y:number):XYZ=>{const q=ab(x);return [q[0]+normal[0]*.021,y,q[1]+normal[2]*.021];};
   d.quad(face+".upperLight","archedWindow","smokeGlass",at(-radius,base),at(radius,base),at(radius,archBase),at(-radius,archBase),normal);
   const segments=d.lod==="far"?4:8;
   for(let i=1;i<=segments;i++){
     const l=(i-1)*Math.PI/segments,r=i*Math.PI/segments;
     d.tri(face+".upperLight","archedWindow","smokeGlass",at(0,archBase),at(radius*Math.cos(l),archBase+dy*.49*Math.sin(l)),
       at(radius*Math.cos(r),archBase+dy*.49*Math.sin(r)),normal);
   }
 }
 return {slope,wall};
}
