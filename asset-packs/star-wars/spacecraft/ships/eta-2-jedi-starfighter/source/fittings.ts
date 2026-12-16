import type { Coat } from "./kit";
import { at, type Point } from "./math";
import type { ExactSettings } from "./settings";

/** Source-local removable fitting registration; dimensions are metres at 5.47 m length. */
interface Berth {
 readonly x:number;
 readonly z:number;
 readonly floor:number;
 readonly outline:readonly Point[];
}
const tau=2*Math.PI;
type Put = (owner:string,coat:Coat,tri:[Point,Point,Point])=>void;

/** @param sink - Adds an independently owned surface.
 * @param p - Checked airframe and resident switches. @param lod - Representation.
 * @param berth - Exact empty well aperture and platform datum. */
export function fittings(sink:Put,p:ExactSettings,lod:0|1|2,berth:Berth):void{
  function circle(owner:string,coat:Coat,sample:(angle:number,radius:number,height:number)=>Point,profile:readonly (readonly [number,number])[],sections:number){
    const rings=profile.map(([radius,h])=>Array.from({length:sections},(_,i)=>sample(tau*i/sections,radius,h)));
    for(let j=0;j<rings.length-1;j++)for(let i=0;i<sections;i++){
      const v=(i+1)%sections, a=at(rings,j),b=at(rings,j+1);
      if(at(profile,j)[0]!==0)sink(owner,coat,[at(a,i),at(b,i),at(a,v)]);
      if(at(profile,j+1)[0]!==0)sink(owner,coat,[at(a,v),at(b,i),at(b,v)]);
    }
  }
  const {x,z,floor}=berth;
  const plinth=(t:number,r:number,y:number):Point=>[x+r*Math.cos(t),y,z+r*Math.sin(t)];
  const service=(t:number,r:number,h:number):Point=>{
    const a=x+r*Math.cos(t),b=z+r*Math.sin(t);
    return [a,-.088-.247*(Math.abs(a)-.740)+h,b];
  };
  if(p.astromech){
    circle('socket.lift','bearing',plinth,[[.172,-.444],[.172,floor],[0,floor]],([18,12,8] as const)[lod]);
    // Retainer surrounds the full-width shoulder rails. It is removed with
    // the resident and cannot cover the mouth of a vacant well.
    if(p.collar)circle('socket.collar','collar',service,[[.214,.002],[.207,.021],[.186,.021],[.186,-.018]],([32,20,12] as const)[lod]);
    // Tiny flanges live in the real side pockets. Keep the central bore
    // clear even when fitting the widest shoe. Two contacts move with
    // the ring, not the resident; the empty cutout must have no tabs.
    if(p.collar&&lod!==2)for(const sign of [-1,1]){
      const u=(x<0?-.475:.475)*sign,v=-.880*sign;
      const corner=(i:number):Point=>{
        const R=i&1?.251:.191,T=i&2?.052:-.052;
        const a=x+u*R-v*T,b=z+v*R+u*T;
        return [a,-.088-.247*(Math.abs(a)-.740)+(i&4?.036:-.002),b];
      };
      for(const [a,b,c,d] of [[0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]] as const){
        sink('socket.collar','frame',[corner(a),corner(c),corner(b)]);
        sink('socket.collar','frame',[corner(b),corner(c),corner(d)]);
      }
    }
  }else if(p.cover){
    // This donor's cutout has a pair of diagonal tabs. A round closure
    // alone leaves two exposed holes; follow the actual cut profile.
    const rim=berth.outline;
    function panel(a:Point,w:number):Point{return [a[0],a[1]+w,a[2]]}
    for(let j=0;j<rim.length;j++){
      const a=at(rim,j),b=at(rim,(j+1)%rim.length),c=panel(a,.020),d=panel(b,.020);
      sink('socket.cover','collar',[a,c,b]);sink('socket.cover','collar',[b,c,d]);
      sink('socket.cover','frame',[c,[x,-.063,z],d]);
    }
  }
  function box(owner:string,coat:Coat,center:Point,w:number,h:number,d:number,flush=false){
    const [x,y,z]=center;
    const corners=Array.from({length:8},(_,i):Point=>[x+((i&1)-.5)*w,y+(((i>>1)&1)-.5)*h,z+(((i>>2)&1)-.5)*d]);
    for(const [a,b,c,d] of [[0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]] as const){
      // An inset panel needs only the front and upper lips at distance.
      if(flush&&a!==0&&a!==2)continue;
      if(flush&&b!==2&&b!==6)continue;
      sink(owner,coat,[at(corners,a),at(corners,b),at(corners,c)]);
      sink(owner,coat,[at(corners,a),at(corners,c),at(corners,d)]);
    }
  }
  if(p.gear){
   for(const sign of [-1,1])for(const nose of [false,true]){
    const x=sign*(nose?.504:.326),z=nose?1.664:-1.261;
    const part=(sign===1?'starboard':'port')+(nose?'.fore':'.aft');
    const top=nose?-.095:-.36,base=-.879,foot=x*p.stance/100;
    const leg=(a:number,r:number,h:number):Point=>[x+(foot-x)*(top-h)/(top-base)+r*Math.cos(a),h,z+r*Math.sin(a)];
    circle(part,'bearing',leg,[[.033,base],[.038,top]],([10,6,4] as const)[lod]);
    if(lod<2)circle(part,'frame',leg,[[.045,(top+base)*.5],[.049,top]],lod===0?10:6);
    if(lod!==2)box(part+'.shoe','liner',[foot,base,z],.138,.047,.204);
    else{
      // At Far keep the four real ground contacts and both sole faces;
      // taper only the hidden upper edge to the strut to save 6t / foot.
      const bottom=([[-1,-1],[-1,1],[1,1],[1,-1]] as const).map(([u,v]):Point=>[foot+.069*u,base-.0235,z+.102*v]);
      const mount:Point=[foot,base+.0235,z];
      for(let k=0;k<4;k++)sink(part+'.shoe','liner',[at(bottom,k),at(bottom,(k+1)%4),mount]);
      sink(part+'.shoe','liner',[at(bottom,0),at(bottom,2),at(bottom,1)]);
      sink(part+'.shoe','liner',[at(bottom,0),at(bottom,3),at(bottom,2)]);
    }
   }
  }
  if(p.upholstery){
    if(p.lights)for(const side of [-1,1])for(let i=0;i<(lod===2?1:3);i++){
      box('cockpit.displays',i===2?'amber':'lamp',[side*(.202+.027*i),.096,-.050],.019,.012,.041,lod===2);
    }
    if(p.seatRibs!==8&&lod!==2)for(let i=0;i<p.seatRibs;i++){
      const t=(i+.5)/p.seatRibs;
      box('cockpit.seat','cushion',[0,.209*t-.031,-.852-.025*t+p.seatSlide*.001],.186,.156/p.seatRibs,.061,lod===1);
    }
  }
  if(p.ribs!==8){
    const rim=(a:number,r:number,h:number):Point=>[Math.cos(a)*r,Math.sin(a)*r,h];
    const width=.014*p.frame/100;
    circle('viewport','glass',rim,[[.283,.238],[0,.238]],p.ribs);
    circle('viewport','frame',rim,[[.286,.232],[.286,.250],[.286-2*width,.250]],p.ribs);
    circle('viewport','frame',rim,[[.132,.248],[.132-width,.248]],p.ribs);
    for(let i=0;i<p.ribs;i++){
      const t=tau*i/p.ribs;
      const a=rim(t-width*4,.126,.247),b=rim(t+width*4,.126,.247),c=rim(t-width*2,.28,.247),d=rim(t+width*2,.28,.247);
      sink('viewport','frame',[a,c,b]);sink('viewport','frame',[b,c,d]);
    }
  }
}
