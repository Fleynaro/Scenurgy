import type { Context } from "../contracts";
import type { ParkGroundSample } from "../urban/amusement/ground-pockets";
import { fade, noise, type Knot } from "./fields";

/** A placed park has maintained short grass where people gather, lighter
 * drought-prone ground by the café, and shaded herbaceous cover where people
 * stop. These are independent of housing density and surface tessellation. */
const colors: Record<ParkGroundSample["use"],readonly [number,number,number]>={
  arrival:[.113,.210,.069],
  family:[.123,.220,.073],
  quiet:[.095,.177,.062],
  cafe:[.139,.205,.076],
  meadow:[.133,.214,.077],
  greenway:[.112,.217,.068],
  grove:[.097,.188,.066],
};

/** Shade the existing native soil. On any verge that could be a real road,
 * wet edge, rock, forest or active field, let the physical survey win. Snow
 * and sediment are evaluated later by the same unmodified terrain path. */
export function parkSward(seed:number,p:Knot,slope:number,context:Context|undefined,sample:ParkGroundSample) {
  if(context?.plantCover===0 || context?.urbanDetail===0 || (context?.era&&context.era!=="modern") ||
    context?.landUse==="service"||context?.landUse==="industrial"||
    p.road<=3||p.major<=5||p.forest<=0||p.field<=2||p.wet<=6||p.sea<=30||slope>=.38)return;
  const pattern=.68*noise(seed^0x16b59,p.x,p.z,15)+.32*noise(seed^0x4d995,p.x-.14*p.z,p.z,6);
  const warm=context?.warmth??.5, moist=context?.wetness??.42;
  const dry=Math.max(0,Math.min(.8,.24+.29*warm-.39*moist+.33*pattern+.45*slope));
  const earth=[.242,.196,.116];
  const saturation=(i:number)=>1+(i===1?.10:.055)*pattern;
  const tones=sample.tones;
  const base=tones ? [0,1,2].map(i=>tones.reduce((sum,t)=>sum+Number(colors[t.use][i])*t.weight,0)/sample.weight)
    : colors[sample.use];
  const rgb=base.map((v,i)=>(v+(Number(earth[i])-v)*dry)*saturation(i));
  const mix=sample.weight*(context?.plantCover??1)*(context?.urbanDetail??1)*
    (1-fade(p.road-3,5))*(1-fade(p.major-5,6))*(1-fade(p.wet-6,7))*
    (1-fade(p.sea-30,11))*fade(slope-.08,.30);
  return mix>0 ? {rgb,mix}:undefined;
}
