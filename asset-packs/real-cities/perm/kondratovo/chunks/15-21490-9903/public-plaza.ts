import { Survey, observedCard, type XYZ, type XZ, type Ink } from "../../../../construction/observed-model";
import { fixedPoints } from "./street-observations";
import { sourcePoint } from "../../coords";
/** The real PUBLIC garden is a concave lawn, not a generic oval or a paving decal.
 * Its west-side notch holds the sculpture. All 14 source vertices (unscaled) come
 * from the geometry of vegetation 1099671 on source page 15/21490/9903.
 * The September public panoramas show a short clipped green carpet, silvery
 * bedding edging and a rust/red open-heart sculpture. Individual plants are
 * procedural, NOT a reconstruction of each leaf, and no people/cars are modelled. */
const points=[[9956,1521],[9964,1529],[9940,1945],[9932,1953],[9740,1945],[9732,1937],[9740,1793],
  [9748,1785],[9836,1785],[9844,1681],[9756,1665],[9748,1665],[9756,1513],[9764,1513]] as const;
export const bedOutline=points.map(([u,v])=>sourcePoint(9903,u/16384,v/16384));
const locate=(p:XZ,r:readonly XZ[])=>{let inside=false,dist=Infinity;
 for(let i=0;i<r.length;i++){const a=r[i]!,b=r[(i+1)%r.length]!,dx=b[0]-a[0],dz=b[1]-a[1];
  if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
  dist=Math.min(dist,Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz));}
 return inside?dist:-dist;};
const random=(i:number,j:number,n:number)=>{let h=Math.imul(i^0x7f4a7c15,0x85ebca77)^Math.imul(j^n,0xc2b2ae35);h=Math.imul(h^(h>>>16),0x27d4eb2d);return ((h^(h>>>14))>>>0)/4294967296;};
/** A continuous bent metal section. Seam rings, not capped overlapping rods,
 * carry normals through changes in tangent. The contour sits in a roughly
 * north/south plane and is viewed from the public roadway to the east. */
function tube(d:Survey,points:readonly XYZ[],radius:number,ink:Ink,id:string){
 const n=d.lod==="near"?8:d.lod==="mid"?6:4, ring:XYZ[][]=[];
 const unit=(p:XYZ):XYZ=>{const l=Math.hypot(...p)||1;return [p[0]/l,p[1]/l,p[2]/l];};
 const cross=(a:XYZ,b:XYZ):XYZ=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 for(let i=0;i<points.length;i++){const a=points[(i+points.length-1)%points.length]!,b=points[(i+1)%points.length]!,at=points[i]!;
   const t=unit([b[0]-a[0],b[1]-a[1],b[2]-a[2]]),v=unit(cross([1,0,0],t)),u=cross(t,v);
   ring.push(Array.from({length:n},(_,k)=>{const s=Math.sin(2*Math.PI*k/n)*radius,c=Math.cos(2*Math.PI*k/n)*radius;
     return [at[0]+c*u[0]+s*v[0],at[1]+c*u[1]+s*v[1],at[2]+c*u[2]+s*v[2]] as XYZ;}));}
 for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length,at=points[i]!;for(let k=0;k<n;k++){const k2=(k+1)%n,a=ring[i]![k]!,b=ring[i]![k2]!,c=ring[j]![k2]!,e=ring[j]![k]!;
   d.quad(id,"artTube",ink,a,b,c,e,[a[0]+b[0]-2*at[0],a[1]+b[1]-2*at[1],a[2]+b[2]-2*at[2]]);}}
}
function artwork(d:Survey,x:number,z:number){
 const v=(u:number,y:number,n:number):XYZ=>[x+n,y,z+u];
 d.box("plazaArt.pad","publicArtPlinth","stone",v(0,.068,0),[0,1],[1,0],2.65,.116,1.51);
 d.box("plazaArt.base","publicArtPlinth","darkBrick",v(0,.23,0),[0,1],[1,0],1.90,.32,.78);
 // Build the two warm tilted sculptural blades as three-dimensional extrusions.
 // The blades form a V below the red outline, leaving a legible opening.
 for(const side of [-1,1]){
  const profile=[[0,.37],[side*1.22,1.39],[side*1.02,1.56],[side*.12,.72]] as const;
  const id="plazaArt.blade."+String(side+1);
  for(const n of [-.25,.25]){const a=profile.map(([u,y])=>v(u,y,n));d.quad(id,"artBlade","terra",a[0]!,a[1]!,a[2]!,a[3]!,[Math.sign(n),0,0]);}
  for(let k=0;k<4;k++){const [u,y]=profile[k]!,[w,h]=profile[(k+1)%4]!;
   d.quad(id,"artBlade",k%2?"deepBrick":"terra",v(u,y,-.25),v(w,h,-.25),v(w,h,.25),v(u,y,.25),[0,(u-w)*side,(h-y)*side]);}
  if(d.lod==="near")for(let k=1;k<7;k++){const f=k/8;d.rod(id+".stitch."+k,"artRelief","goldBrick",v(side*f*1.1,.48+f*.88,.251),
     v(side*(f*1.1+.055),.65+f*.87,.251),.012,.013,5);}
 }
 const stages=d.lod==="near"?54:d.lod==="mid"?34:20,c:XYZ[]=[];
 // Parametric heart gives the correct *opening*, unlike a flat opaque polygon.
 for(let i=0;i<stages;i++){const t=2*Math.PI*i/stages,sy=(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t)+17)/29;
   c.push(v(.76*Math.sin(t)**3,.72+sy*1.39,.14+.05*sy));}
 tube(d,c,.065,"red","plazaArt.redHeart");
}
export function placePlaza(d:Survey,centered=false){
 const h=fixedPoints.plazaHeart,ox=centered?h.x:0,oz=centered?h.z:0,
  boundary=bedOutline.map(([x,z])=>[x-ox,z-oz] as XZ);
 artwork(d,h.x-ox,h.z-oz);
 // Pigment variations follow actual planting belts. Micro-plant positions are
 // deterministic and clipped to the surveyed boundary, never spilling onto footways.
 const xs=bedOutline.map(p=>p[0]),zs=bedOutline.map(p=>p[1]),step=d.lod==="near"?.36:d.lod==="mid"?.53:.84;
 for(let i=Math.floor(Math.min(...xs)/step);i<=Math.ceil(Math.max(...xs)/step);i++)
  for(let j=Math.floor(Math.min(...zs)/step);j<=Math.ceil(Math.max(...zs)/step);j++){
   const x=(i+.28+.43*random(i,j,7))*step,z=(j+.21+.50*random(i,j,13))*step,dist=locate([x,z],bedOutline);
   if(dist<step*.19)continue;
   const silver=dist<.62+.09*Math.sin(z*1.1), ink:Ink=silver?"bloom":random(i,j,21)>.46?"leaf":"leaf2",
    xx=x-ox,zz=z-oz,height=(silver?.19:.25)*(1+.41*random(i,j,32)),r=Math.min(step*.56,dist*.96);
   const id="plazaBed.plants."+String(i-Math.floor(Math.min(...xs)/step))+"."+String(j-Math.floor(Math.min(...zs)/step));
   const n=d.lod==="near"?6:4,phase=random(i,j,43)*6.283;
   for(let q=0;q<n;q++){
    const a=phase+Math.PI*2*q/n,b=phase+Math.PI*2*(q+1)/n;
    const A:XYZ=[xx+Math.cos(a)*r,.04,zz+Math.sin(a)*r],B:XYZ=[xx+Math.cos(b)*r,.04,zz+Math.sin(b)*r],
     C:XYZ=[xx+.018*Math.sin(b),height,zz+.018*Math.cos(a)];
    d.tri(id,"beddingPlant",ink,A,B,C,[.32*Math.cos((a+b)/2),.9,.32*Math.sin((a+b)/2)]);
   }
  }
 return {sourceVertices:boundary.length,observedSculptures:1};
}
export const plazaArtCard=observedCard("karl-marx-public-flowerbed","Цветник с арт-объектом","Пермь / Кондратово / Улица",
 "Открытое сердце на посадочном островке: положение по трём уличным панорамам, форма цветника по исходной карте.",lod=>{
 const d=new Survey(lod),f=placePlaza(d,true);return d.model({...f,area:"vegetation / 1099671"});});

