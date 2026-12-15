import type { Context, PageInput } from "../contracts";
import { boundsOf, dice } from "../core";
import { expand, spatialIndex, touches } from "../core/spatial";
import type { Parcel } from "./frontage";
import { openUse } from "./garden";
import { corners, distance, offset } from "./metric";
import { recessLayout } from "./ribbon-recess";
import type { Slot } from "./pockets";
import { conflict } from "./wayside";

const farPark = 34;

/** This owns only a passive nook inside a dry already-skipped frontage.
 * An identical mark is evaluated at each access and every survey corner. */
export function ribbonPocketUse(context: Context) {
  return context.region === "russia" &&
    (context.era === undefined || context.era === "modern") &&
    (context.density ?? 0) >= 0.56 &&
    (context.urbanDetail ?? 1) >= 0.55 &&
    (context.industry ?? 0) < 0.42;
}

/**
 * The owner's approved park, court, house or site always wins.
 * Select one overlooked spot per complete native road course and bank;
 * never grant a right based on the order in which owners load.
 */
export function vacantRibbonPockets(
  offered: readonly Parcel[], priority: readonly Parcel[], input: PageInput,
): Parcel[] {
  const occupied = spatialIndex(priority.map(plot => ({ bounds: plot.bounds, value: plot })));
  const demand = expand(input.bounds, 32), eligible: Parcel[] = [];
  for (const p of offered) {
    // Retain the existing play court, small public square, and river or
    // relief-park buffer. They do not need an additional competing stop.
    if (occupied(expand(p.bounds, 0.2)).some(other => conflict(p, other)) ||
      occupied(expand(p.bounds, farPark)).some((q) =>
        distance(p.at, q.at) < farPark &&
        (q.green || q.estateGarden || q.bank || openUse(q, input.map.seed) !== undefined))) continue;
    eligible.push(p);
  }
  // Each course/face already nominates one stable station. Losing a
  // nearby candidate to a different course is deterministic and happens
  // before clipping the output to the ordinary frontage halo.
  const nearby = spatialIndex(eligible.map((p) => ({ bounds: p.bounds, value: p })));
  return eligible.filter((p) => touches(p.bounds, demand) &&
    !nearby(expand(p.bounds, 0.2)).some((other) => other.id < p.id && conflict(p, other)))
    .map((p) => {
      const { width, depth, mouth } = recess(p, input.map.seed);
      const full = depth + 0.6;
      return { ...p, bounds:boundsOf(corners(offset(p.at,p.yaw,0,mouth-full/2),
        p.yaw,width+7.4,full)) };
    });
}

/** The whole technical housing bay was surveyed, but the small rest nook
 * only consumes its own strip. The rest keeps normal ground and vegetation. */
function recess(lot: Parcel, seed: number) {
  const pick = (key: string) => dice(seed, lot.id + ":" + key);
  const hand = pick("hand") < 0.5 ? -1 : 1;
  const deep = pick("passing") < 0.56;
  return { hand, width: deep ? 7.3 : 6.55, depth: deep ? 4.15 : 3.55,
    mouth:lot.depth / 2 + lot.verge + lot.kerbReach };
}

/** One passive widening of the real sidewalk, not a loop in the setback.
 * A person who is passing straight through need not use this recess.
 * Draw a separate small planted mass on one side of the open mouth. */
export function ribbonPocketStock(lot: Parcel, seed: number, rise: number): Slot[] {
  const {hand,width,depth,mouth} = recess(lot,seed);
  const center = mouth-depth/2;
  const route: Slot[]=[];
  const add = (tag:string, x:number,z:number,w:number,d:number,options:Slot["options"],step=0) => {
    route.push({id:lot.id+":"+tag, at:offset(lot.at,lot.yaw,x,z),
      width:w,depth:d,options,step,streetside:"square"});
  };
  add("recess",0,center,width,depth,
    [{classId:"public-paving",params:{layout:recessLayout,width,depth,rise,side:hand}}]);
  // Front face points back to the existing public sidewalk. The opposite
  // shoulder of the hard top stays available next to the armrest.
  add("seat",hand*0.76,center-0.55,2.5,1.1,
    [{classId:"bench",params:{shell:"wood",places:3,armEnds:true,gap:0}}],rise);
  add("needle-bank",hand*(width/2+1.12),center-0.61,2.17,2.25,[
    {classId:"tree",params:{
      height:1.5,radius:0.6,depth:0.88,needle:1,pinnate:0,lean:0,windsweep:0,
      lower:0.37,upper:0.86,crownBase:0.09,peak:0.3,leader:0.82,
      tiers:6,whorl:3,forks:2,trunkRadius:0.05,bark:0x6d6b5d,
      foliage:0x354c3a,flush:0x5a6451,rootCount:0,rootExposure:0,
      cluster:0.56,leafDensity:0.86,autumn:0,blossom:0,
    }},
  ]);
  add("twig-bank",hand*(width/2+2.55),center+0.1,2.21,2.20,[
    {classId:"shrub",params:{
      height:0.81,radius:0.68,depth:0.86,spread:0.15,lean:0,variation:0.14,
      canes:10,forks:3,leaves:6,density:(lot.context.winter ?? 0)>=0.8 ? 0.09 : 0.84,
      occupied:0.91,bladeLength:75,flowers:0,berries:0,bark:0x716a56,
      leaf:0x455239,fresh:0x6c7b59,senescent:0x8f7054,
    }},
  ]);
  return route;
}
