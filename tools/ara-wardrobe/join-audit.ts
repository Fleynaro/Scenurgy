import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { faces, rayIndex, type Point } from "./geometry-check";

type Frame = {
  /** Hips joint in the actual bind/posed frame. */
  readonly origin: Point;
  readonly right: Point;
  readonly up: Point;
  readonly front: Point;
};
type Mode = "covered" | "intentionally-open";
type Data = {
  readonly top: readonly GalleryMesh[];
  readonly lower: readonly GalleryMesh[];
  readonly bare: readonly GalleryMesh[];
  readonly exposed: readonly GalleryMesh[];
};
type Witness = {
  readonly angle: number;
  readonly upper: number;
  readonly waistband: number;
  readonly gap: number;
  readonly unsupported: number;
  /** Local height of the final sample of a longest missing-skin segment. */
  readonly unsupportedTo: number|undefined;
  readonly topStandOff: number | undefined;
  readonly lowerStandOff: number | undefined;
};
function mix(frame:Frame,u:number,v:number,w:number):Point {
  const d=(i:0|1|2)=>frame.right[i]*u+frame.up[i]*v+frame.front[i]*w;
  return [d(0),d(1),d(2)];
}
const add=(a:Point,b:Point):Point=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const scaled=(a:Point,s:number):Point=>[a[0]*s,a[1]*s,a[2]*s];

export const uprightWaist=(origin:Point):Frame=>({origin,right:[1,0,0],up:[0,1,0],front:[0,0,1]});

/**
 * @param data - ACTUAL fitted/posed draw buffers. The bare and exposed
 * skin are separate signals; a true topology gap is not bare skin or shadow.
 * @param frame - Waist axial reference, following the actual hips pose.
 * @param stature - Actor metres, for scale-consistent geometric tolerance.
 * @param mode - This layer pair’s authored continuity. Crops, open jackets
 * and deliberate skin exposure cannot silently inherit this assertion.
 * @returns Common meridian overlap, maximal radial stand-off from actual
 * actor as a finite-surface support witness, and longest body-unsupported
 * run between the shirt hem and waistband measured in metres.
 */
export function auditWaistJoin(data:Data,frame:Frame,stature:number,mode:Mode){
  const n=48, step=0.0025*(stature/1.74);
  const rings=[data.top,data.lower,data.bare,data.exposed].map(mesh=>rayIndex(faces(mesh)));
  const [upper,lower,bare,exposed]=rings;
  if(!upper||!lower||!bare||!exposed) throw Error("Missing waist shell witnesses");
  const rows:Witness[]=[];
  for(let k=0;k<n;k++){
    const angle=k*2*Math.PI/n;
    const radial=mix(frame,Math.sin(angle),0,Math.cos(angle));
    const dir=scaled(radial,-1), reach=0.45*stature;
    // A high-cropped hem may start above the closed-shirt window. Sample
    // through the ribs so a high cut cannot silently produce zero witnesses.
    const samples=Array.from({length:mode==="intentionally-open"?233:145},(_,i)=>{
      const height=(i-55)*step;
      const p=add(add(frame.origin,scaled(frame.up,height)),scaled(radial,reach));
      // Deliberately include shell reverses: a confirmed backdrop gap must
      // not be confused with a garment seam temporarily facing inside-out.
      return {height,top:upper(p,dir,radial,reach+0.035,-.999),
        lower:lower(p,dir,radial,reach+0.035,-.999),bare:bare(p,dir,radial,reach+0.035,-.999),
        exposed:exposed(p,dir,radial,reach+0.035,-.999)};
    });
    const top=samples.find(s=>s.top), low=samples.filter(s=>s.lower).at(-1);
    if(!top||!low||!top.top||!low.lower)continue;
    const gap=Math.max(0,top.height-low.height-step);
    let unsupported=0,current=0,unsupportedTo:number|undefined;
    for(const s of samples){
      if(s.height<=low.height||s.height>=top.height||!s.bare||s.exposed){
        current=0;
        continue;
      }
      current+=step;
      if(current>unsupported){unsupported=current;unsupportedTo=s.height;}
    }
    rows.push({unsupportedTo,angle:k*360/n,upper:top.height,waistband:low.height,gap,unsupported,
      topStandOff:top.bare&&top.bare.distance-top.top.distance,
      lowerStandOff:low.bare&&low.bare.distance-low.lower.distance});
  }
  const bad=new Set(rows.filter(row=>row.unsupported>=2*step).map(row=>row.angle));
  let span=0,run=0;
  for(let i=0;i<n*2;i++){
    run=bad.has((i%n)*360/n)?Math.min(n,run+1):0;
    span=Math.max(span,run*360/n);
  }
  return {mode,required:mode==="covered",samples:rows,arcDegrees:span,
    geometricGap:Math.max(0,...rows.map(s=>s.gap)),
    unsupported:Math.max(0,...rows.map(s=>s.unsupported)),
    // Capture bad transitions at the render-facing 3/4 side, not only front.
    visibleDefect:mode==="covered"&&span>=15&&rows.some(row=>row.unsupported>=3*step)};
}
