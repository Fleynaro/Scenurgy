/** Restricted scalar uniforms to one reviewed ship-pattern program, not executable code or images. */
type Vec4=readonly [number,number,number,number];
export interface GalleryAnalyticPaint {
 /** Fixed analytical program, spatially local to one rigid lit draw. */
 readonly kind:"eta2-skin"|"eta2-foil";
 /** Linear graphite RGB plus source-to-model metres conversion. */
 readonly base:Vec4;
 /** Linear enamel RGB plus coverage multiplier in source metres. */
 readonly enamel:Vec4;
 /** Stencil/foil selector, engraved repetitions, seam/sweep, weathering. */
 readonly controls:Vec4;
}

/** @param value - Untrusted worker-side mesh finish. Reject invalid multipliers. */
export function validGalleryAnalyticPaint(value:unknown):value is GalleryAnalyticPaint {
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 const p=value as Partial<GalleryAnalyticPaint>;
 /** @param v - Candidate ordered uniform. @returns Safe finite four scalars. */
 const vec=(v:unknown):v is Vec4=>Array.isArray(v)&&v.length===4&&v.every(x=>typeof x==="number"&&Number.isFinite(x));
 if(!vec(p.base)||!vec(p.enamel)||!vec(p.controls))return false;
 const channels=[...p.base.slice(0,3),...p.enamel.slice(0,3)];
 const [flag,n,offset,wear]=p.controls;
 return channels.every(x=>x>=0&&x<=1)&&p.base[3]>=.8&&p.base[3]<=1.2&&
  p.enamel[3]>=.6&&p.enamel[3]<=1.3&&wear>=0&&wear<=1&&Number.isInteger(n)&&
  ((p.kind==="eta2-skin"&&(flag===0||flag===1)&&n>=0&&n<=6&&(offset===0||offset===1))||
   (p.kind==="eta2-foil"&&flag===2&&n>=1&&n<=4&&offset>=-.15&&offset<=.15));
}

