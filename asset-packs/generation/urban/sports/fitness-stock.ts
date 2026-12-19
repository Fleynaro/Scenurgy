import exterior from "@scenurgy/streetscape-pack/gallery";
import type { Provider, Values } from "../../contracts";
import { assetResult, rejection } from "../../resolver/assets";
import { courtFloor, gateWidth, geometry, fixture, card } from "./stock";

export const fitnessProviderId="russia.neighbourhood-fitness";

const substrate={material:"sports-floor",stock:"paving",color:[.35,.36,.357],roughness:.91} as const;
const enamel={material:"fitness-enamel",stock:"metal",color:[.21,.32,.30],roughness:.6,metallic:.48} as const;
const hardware={material:"fitness-galvanized",stock:"metal",color:[.46,.49,.47],roughness:.51,metallic:.76} as const;
const rubber={material:"fitness-wearing-course",stock:"paving",color:[.37,.25,.205],roughness:.95} as const;
const paleRubber={material:"fitness-wearing-course",stock:"paving",color:[.24,.30,.26],roughness:.95} as const;
const wayfinding={material:"fitness-markings",color:[.76,.76,.70],roughness:.91} as const;

type Programme = Readonly<{width:number;depth:number;form:"strength"|"balance";mirror:boolean;trim:boolean}>;
/** @param source - Explicit native provider values read by the planner.
 * @returns Valid metres and the two physical programmes, not merely colours.
 * Negative or unsupported stock receives no public right to a partial build. */
function configuration(source:Values={}):Programme|undefined {
  const keys=new Set(["width","depth","form","mirror","trim"]);
  if(Object.keys(source).some(k=>!keys.has(k)))return;
  const width=source.width??10.65,depth=source.depth??10.4,form=source.form??"strength";
  const mirror=source.mirror??false,trim=source.trim??false;
  if(typeof width!=="number"||!Number.isFinite(width)||width<10.2||width>14.4||
    typeof depth!=="number"||!Number.isFinite(depth)||depth<9.8||depth>14.9||
    (form!=="strength"&&form!=="balance")||typeof mirror!=="boolean"||typeof trim!=="boolean")return;
  return {width,depth,form,mirror,trim};
}

/** Commission a publicly surveyed, level training site. Real bars, steel
 * plates, and bench share one wearing platform but never block its path. */
export const fitnessGroundProvider:Provider={
  id:fitnessProviderId,classes:["fitness-ground"],pinnedOnly:true,
  async build(r){
    const p=configuration(r.params);
    if(!p)return rejection(r,"invalid","Neighbourhood fitness area needs an eligible size and programme.");
    const g=geometry(),y=courtFloor,w=p.width/2,d=p.depth/2;
    const landing=1.05, accessEnd=d-landing;
    const half=gateWidth/2;
    const side=p.mirror?-1:1;
    // The three front plates butt at the same elevation. Only the middle
    // has a walk-contact surface, to rule out an approach to a rail base.
    for(const sign of [-1,1]){
      const band=w-half;
      g.block("front.runoff."+String(sign+1),substrate,[band,y,landing],
        [sign*(half+band/2),y/2,d-landing/2]);
    }
    g.block("access.walk.fitness",substrate,[gateWidth,y,landing],[0,y/2,d-landing/2]);
    g.block("floor.training",substrate,[p.width,y,p.depth-landing],[0,y/2,-landing/2]);
    const tone=p.trim?paleRubber:rubber;
    for(const sign of [-1,1]){
      // Thin optical material only; app uses the single real sports-floor.
      g.block("wearing.station."+String(sign+1),tone,[3.72,.003,5.72],
        [sign*(w-2.14),y+.003,-d+3.19]);
    }
    // Signed circulation stays between both stations, all the way to the
    // rear rest turn. The sparse stripe does not introduce collision steps.
    for(const sign of [-1,1]){
      g.line("walk.limit."+String(sign+1),sign*half,accessEnd-.52,sign*half,-d+.8,y+.005,.034);
    }
    /** @param tag - Stable semantic id for visible plate and fixed tube.
     * @param x - Across the facility from its centre, metres.
     * @param z - Depth coordinate measured from the site centre, metres.
     * @param h - True fixed tube top above the floor, metres. */
    function post(tag:string,x:number,z:number,h:number) {
      g.block(tag+".plate",hardware,[.21,.035,.21],[x,y+.0175,z]);
      g.block(tag+".post",enamel,[.079,h,.079],[x,y+h/2,z]);
      if(r.lod<2)g.block(tag+".cap",hardware,[.086,.022,.086],[x,y+h-.006,z]);
    }
    /** @param tag - Stable equipment id.
     * @param x - Across-plot centre, metres.
     * @param z - Inline station centre, metres.
     * @param h - Cross member height above the floor, metres.
     * @param span - Clear opposing grip/post span, metres. */
    function pull(tag:string,x:number,z:number,h:number,span:number) {
      post(tag+".left",x-span/2,z,h+.07);
      post(tag+".right",x+span/2,z,h+.07);
      g.block(tag+".crossbar",hardware,[span+.077,.038,.038],[x,y+h,z]);
    }
    /** @param tag - Stable programme subassembly.
     * @param x - Across the facility, metres.
     * @param z - Centre of parallel rail length, metres.
     * @param h - Rail height above the slab, metres.
     * @param width - Grip separation, metres.
     * @param length - Usable training stroke, metres. */
    function parallel(tag:string,x:number,z:number,h:number,width:number,length:number) {
      for(const s of [-1,1]){
        const a=x+s*width/2,n=tag+"."+String(s+1);
        for(const end of [-1,1])post(n+"."+String(end+1),a,z+end*(length/2-.16),h);
        g.block(n+".rail",hardware,[.047,.047,length],[a,y+h,z]);
      }
    }
    const x=side*(w-2.13);
    pull("pullup.primary",x,-d+2.26,p.form==="strength"?2.24:2.05,1.40);
    if(p.form==="strength"){
      pull("pullup.secondary",x,-d+4.66,1.77,1.27);
      parallel("dips",-x,-d+3.16,1.21,.63,1.82);
      // Entire workout can change its topology: this is a low
      // push-up station with front knee clearance, not a second copy.
      pull("low.pushup",-x,-d+5.13,.69,1.16);
    } else {
      parallel("assisted.balance",-x,-d+3.21,.99,.89,2.72);
      pull("transfer.rear",x,-d+4.74,.97,1.42);
      if(r.lod<2)for(let i=0;i<4;i++){
        const z=-d+2.09+i*.65;
        g.line("balance.step."+i,-x-.255,z,-x+.255,z,y+.006,.042);
      }
    }
    // Both layouts keep furniture in the waiting pocket outside the
    // painted active strips, without taking the circulation throat.
    const seat=await fixture(card(exterior,"waiting-seats"),"recovery",r,
      {shell:"wood",places:3,gap:0,armEnds:true,width:.53,armStep:0},
      [-x,y,d-2.02],true);
    for(const s of [-1,1]){
      g.block("guard."+String(s+1)+".left",enamel,[.074,.82,.074],[s*(w-.24),y+.41,d-1.05]);
      g.block("guard."+String(s+1)+".right",enamel,[.074,.82,.074],[s*(half+.48),y+.41,d-1.05]);
      const reach=w-half-.72;
      g.block("guard."+String(s+1)+".rail",enamel,[reach+.074,.055,.055],
        [s*(w-.24-reach/2),y+.69,d-1.05]);
    }
    return assetResult(r,fitnessProviderId,p,[...g.finish(),...seat],0,{x:0,y:0,z:0});
  },
};
