import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import type {WestKamskayaShape} from "./index";

export const goldId="2101831721";
const eave=5.0,slope=.305;
const between=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
/** Warm brick, a charcoal hip and two short capped flues are visible around
 * the near garage at station 2618. Original row 776 stays exactly in plan.
 * The view yields a taller crest than the original 5 m roof cap; no doors
 * or windows are extrapolated onto the occluded rear of the house. */
export function drawGoldHip(s:Survey,g:WestKamskayaShape,o:XZ){
 if(g.walls.length!==4||g.tops.length!==2||g.plans.length||g.walls[0]?.[2]!==-320.002||g.tops.some(t=>t[0]!==5))return false;
 const k="kondratovo.west-kamskaya.observed.b"+goldId;
 const pts=g.walls.map(w=>[w[2]!,w[3]!] as XZ);
 const c=pts.reduce<XZ>((v,p)=>[v[0]+p[0]/4,v[1]+p[1]/4],[0,0]);
 const d=pts.map((a,i)=>{
  const b=pts[(i+1)%4]!,l=Math.hypot(b[0]-a[0],b[1]-a[1]),f=(p:XZ)=>((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]))/l,m=Math.sign(f(c));return (p:XZ)=>m*f(p);
 });
 const roof=(p:XZ)=>eave+slope*Math.max(0,Math.min(...d.map(f=>f(p))));
 const v=(p:XZ,y:number):XYZ=>[p[0]-o[0],y,p[1]-o[1]];
 for(const [i,a] of pts.entries()){
  const b=pts[(i+1)%4]!,n:XYZ=[b[1]-a[1],0,a[0]-b[0]];
  s.quad(k+".wall"+i,"observedGoldBrickWall","warmBrick",v(a,0),v(b,0),v(b,eave),v(a,eave),n);
  s.quad(k+".eave"+i,"observedHipEave","weatheredAnthraciteRoof",v(a,eave-.12),v(b,eave-.12),v(b,eave),v(a,eave),n);
 }
 // Intersect the actual map triangles with the four equal-pitch face
 // regions. This preserves even the slightly oblique archive footprint.
 for(const t of g.tops){
  const [,x,z,X,Z,U,V]=t as [number,number,number,number,number,number,number];
  for(const [i,di] of d.entries()){
   let poly:XZ[]=[[x,z],[X,Z],[U,V]];
   for(const [j,dj] of d.entries())if(j!==i&&poly.length){
    const out:XZ[]=[];let a=poly.at(-1)!,da=dj(a)-di(a);
    for(const b of poly){
     const db=dj(b)-di(b);
     if((da<0)!==(db<0))out.push(between(a,b,da/(da-db)));
     if(db>=0)out.push(b);a=b;da=db;
    }
    poly=out;
   }
   for(let j=2;j<poly.length;j++){
    const a=poly[0]!,b=poly[j-1]!,c=poly[j]!;s.tri(k+".roof","observedHipRoof","brownSlateRoof",v(a,roof(a)),v(b,roof(b)),v(c,roof(c)),[0,1,0]);
   }
  }
 }
 const a=pts[0]!,b=pts[1]!,l=Math.hypot(b[0]-a[0],b[1]-a[1]),u:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],n:XZ=[u[1],-u[0]];
 const at=(f:number,y:number,d=0):XYZ=>{const [x,z]=between(a,b,f);return [x+n[0]*d-o[0],y,z+n[1]*d-o[1]];};
 if(s.lod!=="far"){
  for(const [i,f] of [.35,.51,.64,.79].entries()){
   s.box(k+".window-trim"+i,"observedGoldWindowTrim","deepBrick",at(f,3.83,.014),u,n,1.03,1.05,.049);
   s.box(k+".window"+i,"observedGoldUpperGlazing","glass2",at(f,3.83,.043),u,n,.89,.92,.024);
   s.box(k+".mullion"+i,"observedGoldWindowMullion","shutterBuff",at(f,3.83,.057),u,n,.047,.92,.029);
  }
  // The deep entrance hood belongs to the centre bay, not the garage.
  const entrance=.59;
  s.box(k+".door","observedRecessedEntrance","door",at(entrance,1.18,.029),u,n,1.01,2.25,.04);
  const mid=at(entrance,2.36,.018),arc=(f:number):XYZ=>[mid[0]+u[0]*.70*Math.cos(f),mid[1]+.37*Math.sin(f),mid[2]+u[1]*.70*Math.cos(f)];
  for(let i=1;i<=8;i++)s.rod(k+".entry-arch","observedBrickEntranceArch","deepBrick",arc((i-1)*Math.PI/8),arc(i*Math.PI/8),.085,.085,6);
 }
 for(const [i,f] of [.35,.69].entries()){
  const [x,z]=between(a,b,f),p:XZ=[x*.45+c[0]*.55,z*.45+c[1]*.55],base=roof(p)-.13;
  s.box(k+".flue"+i,"observedShortBrickFlue","warmBrick",v(p,base+.42),u,n,.37,.84,.42);
  s.box(k+".flue-cap"+i,"observedFlueCap","deepBrick",v(p,base+.88),u,n,.47,.09,.51);
 }
 return true;
}
