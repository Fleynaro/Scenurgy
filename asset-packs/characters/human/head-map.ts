import type {V} from "@scenurgy/asset-sdk/skinned-mesh";
import { type Anatomy } from "./anatomy";
import {read} from "./atlas";
import {partition} from "./partition";

type Corner={id:number,pt:V};
type Face=readonly [Corner,Corner,Corner];
type Edge=readonly [V,V];
type Support={level:number,pivot:number,contour:Edge[]};
const spacing=0.009;
const bin=(y:number)=>Math.floor(y/spacing);

/** Extract the actor's actual external head envelope. Eyelids, nose,
 * ears and back of skull use a common coordinate system. The editable
 * hair operator should add a loft, not author a second skull underneath. */
export class HeadMap {
 private bands=new Map<number,Face[]>();
 private contours=new Map<number,Support>();
 /** @param shape - Current body. Use the dense chart even at distance:
  * an LOD decision must not change a brow position or the hairstyle. */
 constructor(private readonly shape:Anatomy){
   for(const region of partition(0).values()){
     if(region.parent!=="head")continue;
     const corner=(i:number)=>{const id=read(region.indices,i);return {id,pt:shape.point(id)};};
     for(let k=0;k<region.indices.length;k+=3){
       const row:Face=[corner(k),corner(k+1),corner(k+2)];
       const heights=row.map(c=>bin(c.pt[1]));
       for(let b=Math.min(...heights);b<=Math.max(...heights);b++){
         const bucket=this.bands.get(b)??[];
         bucket.push(row);this.bands.set(b,bucket);
       }
     }
   }
 }

 /** @param x - Lateral offset, metres. @param y - Absolute height, metres.
  * Project onto the nearest surface from the camera-facing side. Interpolate
  * the *same* barycentric weights for follicle position and expression delta. */
 front(x:number,y:number){
   let picked:{z:number,weights:readonly (readonly [number,number])[]}|undefined;
   for(const [a,b,c] of this.bands.get(bin(y))??[]){
     const ax=a.pt[0]-c.pt[0],ay=a.pt[1]-c.pt[1],bx=b.pt[0]-c.pt[0],by=b.pt[1]-c.pt[1];
     const d=ax*by-ay*bx;
     if(d<=1e-12)continue;
     const u=((x-c.pt[0])*by-(y-c.pt[1])*bx)/d,v=(ax*(y-c.pt[1])-ay*(x-c.pt[0]))/d;
     if(u<0||v<0||u+v>1)continue;
     const w=1-u-v;
     const z=a.pt[2]*u+b.pt[2]*v+c.pt[2]*w;
     if(!picked||z>picked.z)picked={z,weights:[[a.id,u],[b.id,v],[c.id,w]]};
   }
   return picked;
 }

 /** @param level - A horizontal cut at the deformed hairline. */
 private slice(level:number):Support{
   const cached=this.contours.get(level);
   if(cached)return cached;
   const contour:Edge[]=[];
   let lo=Infinity,hi=-Infinity;
   for(const row of this.bands.get(bin(level))??[]){
     const intersections:V[]=[];
     for(let k=0;k<3;k++){
       const a=read(row,k).pt,b=read(row,(k+1)%3).pt;
       if((a[1]<level)===(b[1]<level))continue;
       const t=(level-a[1])/(b[1]-a[1]);
       const z=a[2]+t*(b[2]-a[2]);
       intersections.push([a[0]+t*(b[0]-a[0]),level,z]);
       lo=Math.min(lo,z);hi=Math.max(hi,z);
     }
     if(intersections.length===2)contour.push([read(intersections,0),read(intersections,1)]);
   }
   const result={level,pivot:(lo+hi)/2,contour};
   this.contours.set(level,result);
   return result;
 }
 /** @param angle - Hair azimuth. @param y - Height in metres. Pass
  * the nearest intersection to the hair operator. A second intersection
  * on an ear must never make the scalp bulge out to cover that ear. */
 scalp(angle:number,y:number):V|undefined{
   const {scale,p}=this.shape;
   const pad=0.021*scale;
   const level=Math.min(y,p.height-0.01*scale);
   const sample=(i:number)=>{
     const {contour,pivot}=this.slice(i);
     const dx=Math.sin(angle),dz=Math.cos(angle);
     let distance=Infinity;
     for(const [a,b] of contour){
       const x=b[0]-a[0],z=b[2]-a[2],denom=dx*z-dz*x;
       if(Math.abs(denom)<1e-12)continue;
       const t=(dz*a[0]-dx*(a[2]-pivot))/denom;
       if(t<0||t>1)continue;
       const r=dx*(a[0]+t*x)+dz*(a[2]-pivot+t*z);
       if(r>0)distance=Math.min(distance,r);
     }
     if(!Number.isFinite(distance))return;
     const radius=(distance+pad)*Math.min(1,Math.sqrt(Math.max(0,p.height-y)/Math.max(1e-9,p.height-i)));
     return [dx*radius,pivot+dz*radius] as const;
   };
   const step=0.04*scale,lo=Math.floor(level/step)*step,hi=Math.min(lo+step,p.height-0.01*scale);
   const a=sample(lo),b=sample(hi);
   if(!a||!b)return;
   const t=(level-lo)/Math.max(1e-9,hi-lo);
   return [a[0]+t*(b[0]-a[0]),y,a[1]+t*(b[1]-a[1])];
 }
}
