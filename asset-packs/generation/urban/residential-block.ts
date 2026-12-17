import type { Context, PageInput, Surface } from "../contracts";
import { dice } from "../core";
import { regionalOffer, regionalSkyline, panelDoors } from "../resolver/regional";
import { residentialGate } from "./court-access";
import { innerYard } from "./inner-yard";
import type { Parcel } from "./frontage";
import { courtTrees } from "./garden";
import { corners, offset } from "./metric";
import type { QuarterRequest } from "./panel-corner";
import { clearWalk, type Kind, type SharedResidentialCourt, type Slot } from "./pockets";

// The same full, sill-to-eaves envelopes as the signed pedestrian pair.
// Here each side is only one stair section; the rear bar has two.
const face = 13.4;
const short = 11.6;
const long = 22.6;
const halfDrive = 2.8;
const bearing = 0.19;

function allowed(c: Context, lot: Parcel) {
  const centre = c.centrality ?? lot.centerScore;
  return c.region === "russia" && (c.era === undefined || c.era === "modern") &&
    centre >= 0.2 && centre < 0.76 && (c.density ?? lot.density) >= 0.61 &&
    (c.industry ?? 0) < 0.45 && (c.urbanDetail ?? 1) > 0;
}

/** @param lot - Complete admitted parcel, including its own retained footway.
 * @param input - Signed land, local policies and original roads, never camera state.
 * @param rise - Ground to native sidewalk top; the road owns its actual level crossing.
 * @param request - The same stock and footprint transform as infill and horizon.
 * @returns A U of three independent stair blocks, four walkable entrances and
 * one reversing head. If even one door fails, fall back to the original programme.
 * The lot does not expand: the U consumes an unusually deep, wide end address,
 * never a neighbour, park, detached plot or unowned hole between page crops. */
export function residentialBlock(
  lot: Parcel, input: PageInput, rise: number, request: QuarterRequest, surface?: Surface,
): Slot[] | undefined {
  const { id, width, depth, at, yaw, driveFront, pavingWidth } = lot;
  if (!driveFront || !lot.panelPairFront || lot.station + 1 !== lot.count ||
      !lot.kerbReach || lot.roadWidth < 8.8 || lot.roadWidth > 11 ||
      lot.court || lot.ribbon || lot.village || lot.green || lot.exposed ||
      lot.bench || lot.terraceCourt || lot.recreation || lot.courtLink || lot.returns.length ||
      lot.urbanity < 0.82 || depth < 30 || width < 36 || pavingWidth < width ||
      driveFront.route.turnHeads?.length || !allowed(lot.context, lot)) return;
  const draw = (tag: string) => dice(input.map.seed, id + ":inward-block:" + tag);
  // One construction campaign, not one throw per individual building.
  // Leave some wide lots intact or available for staggered pedestrian pairs.
  const bias = lot.townGrain === "estate" ? 0.74 : 0.39;
  if (draw("lease") > bias * Math.min(1, (lot.density - 0.51) / 0.15)) return;

  // Z increases towards the public road. The rear walk runs all the way
  // across the closed end of the service head, clear of the stair noses.
  const hand = draw("hand") < 0.5 ? -1 : 1;
  const back = -depth / 2;
  const apron = lot.verge + lot.kerbReach;
  const street = depth / 2 + apron;
  const cross = back + 14.2;
  const stop = cross + clearWalk;
  const length = street - stop;
  if (length < 18 || length - apron < 13.4 || length > 26) return;
  const lane = offset(at, yaw, 0, (stop + street) / 2);
  const gate = residentialGate(lot, input, at, lane, offset(at, yaw, 0, street), hand);
  if (!gate) return;
  const walk = Math.min(clearWalk, width / 2 - face - halfDrive - 0.08);
  const inner = halfDrive + walk;
  if (walk < 1.65) return;
  const slots: Slot[] = [];
  const homes: SharedResidentialCourt["homes"][number][] = [];
  const exits: SharedResidentialCourt["exits"][number][] = [];

  /** @param key - Address relative to this owner. @param x - Along the street.
   * @param z - Signed normal. @param w - Across-site width. @param d - Depth.
   * @param options - Existing native provider offers. @returns A complete lease
   * only after centre, all corners and the editor's protected footprint pass. */
  function piece(key: string, x: number, z: number, w: number, d: number, options: readonly Kind[]) {
    const limit = key.startsWith("street") ? pavingWidth : width;
    if (Math.min(w, d) < 1 || Math.abs(x) + w / 2 > limit / 2 + 1e-5 ||
        z - d / 2 < back - 1e-5 || z + d / 2 > street + 1e-5) return;
    const pos = offset(at, yaw, x, z);
    const loop = corners(pos, yaw, w, d);
    if (input.protectedLand?.(loop) ||
        [pos, ...loop].some(p => !allowed(input.contextAt(p), lot))) return;
    return { id: id + ":inward-block:" + key, at: pos, width: w, depth: d, options } satisfies Slot;
  }

  /** @param key - Independent bearing course. @param x - Centre along the frontage.
   * @param z - Normal centre. @param w - Horizontal run. @param d - Normal run.
   * @returns A flush walk or bearing; a car apron is never an entrance spur. */
  function pave(key: string, x: number, z: number, w: number, d: number) {
    const part = piece(key, x, z, w, d, [
      {classId:"public-paving",params:{width:w,depth:d,rise,side:1,skew:0}},
    ]);
    if (!part) return false;
    slots.push(key.startsWith("spur") ? { ...part, entrySpur: true } : part);
    return true;
  }
  const drive = piece("drive", 0, (stop + street) / 2, 2 * halfDrive, length, [
    {classId:"public-paving",params:{
      layout:"service-drive",width:2 * halfDrive,depth:length,side:hand,rise,apron,shortCourt:true,
    }},
  ]);
  if (!drive) return;
  slots.push({ ...drive, gate });
  const tall = draw("renewal") < 0.26 + 0.55 * (lot.context.cost ?? 0.47);
  const oldFloors = draw("walk-up-height") < 0.35 ? 4 : 5;
  // A rear lift slab in a mixed campaign; alternatively one end section
  // is taller. Every other section shares a walk-up height and porch model.
  const high = tall ? 0 : draw("older") < 0.47 ? undefined : hand;
  const rear = back + face / 2 + 0.25;
  const rearOffset = hand * (draw("shift") - 0.5) * 1.8;
  const forward = depth / 2 - short / 2 - 0.35;
  const stagger = Math.min(3.8, forward - (back + 16.35 + short / 2));
  if (stagger < 0) return;
  const through = street - clearWalk;
  const named=(name:string)=>id + ":inward-block:" + name;
  for (const side of [0, -1, 1]) {
    const lift = high === side;
    const x = side === 0 ? rearOffset : side * (width / 2 - face / 2 - 0.05);
    const z = side === 0 ? rear : forward - stagger *
      (side === hand ? 0.56 + draw("setback") * 0.44 : draw("other") * 0.32);
    const count = side ? 1 : 2;
    const params = {
      sections: count, bays: 1, bayWidth: lift ? 3.2 : 3.25, coreWidth: lift ? 3.05 : 2.85,
      depth: lift ? 10 : 9.4, floors: lift ? (draw("height") < 0.55 ? 8 : 9) : oldFloors,
      ...(lift ? { annexDepth: 0, stagger: 0, coreStep: -0.28, plinth: 0.44, porchDepth: 1.24 }
        : { plinth: 0.40, canopyDepth: 1.24 }),
    };
    const option = { ...regionalOffer(lift ? "lift-slab" : "walk-up"), params };
    const shell = piece("bar" + String(side), x, z, side ? face : long, side ? short : face, [option]);
    if (!shell) return;
    const home: Slot = { ...shell, step: rise, ...(side
      ? { turn: -side * Math.PI / 2, perpendicular: true as const }
      : { horizonMass: true as const }) };
    const native = request(home, option);
    const silhouette = regionalSkyline(native);
    const doors = silhouette && panelDoors(native);
    const span = (2 * params.bayWidth + params.coreWidth) * count;
    if (!silhouette || !doors || doors.length !== count ||
        Math.abs(Number(silhouette.width) - span) > 1e-5) return;
    slots.push(home);
    const doorPaths:string[] = [];
    const base = params.depth + 2 * bearing;
    if (!pave("base" + String(side), x, z, side ? base : span + 0.42, side ? span + 0.42 : base)) return;
    if (!side) {
      // The rear wing faces the street; each stair lands on its own
      // spur into the common end walk, never in the reversing bay.
      const foot = z + base / 2;
      const half = Math.max(inner,...doors.map(d=>Math.abs(x + d.approach[0]) + 1.15));
      if (!pave("cross",0,cross + clearWalk / 2,2 * half,clearWalk)) return;
      for (const [i,door] of doors.entries()) {
        if (z + door.approach[1] - 0.55 > cross - 0.12 ||
            !pave("spur0." + String(i),x+door.approach[0],(cross+foot)/2,
              Math.max(1.62,Math.min(2.25,door.stairWidth)),cross-foot)) return;
        doorPaths.push(named("spur0."+String(i)));
      }
    } else {
      const door = doors[0];
      if (!door || Math.abs(door.approach[0]) > 1e-5) return;
      const foot = Math.abs(x) - base / 2;
      const bank = pavingWidth / 2 - halfDrive;
      if (Math.abs(x) - (door.approach[1] - 0.55) < inner + 0.12 ||
          z - 1.125 < stop || z + 1.125 > through ||
          !pave("street"+String(side),side*(halfDrive + bank / 2),street-clearWalk/2,bank,clearWalk) ||
          !pave("walk"+String(side),side*(halfDrive+walk/2),(stop+through)/2,walk,through-stop) ||
          !pave("spur"+String(side),side*(inner+foot)/2,z,foot-inner,
            Math.max(1.62,Math.min(2.25,door.stairWidth)))) return;

      doorPaths.push(named("spur"+String(side)));
      exits.push({walk:named("walk"+String(side)),frontage:named("street"+String(side))});

      // Preserve bare ground between the strips. Grow a tree in each
      // available front pocket and optionally in the larger rear fleck,
      // never on the footway or through a balcony.
      const room = through - (z + short / 2);
      const crown = Math.min(6.7, room - 0.24);
      if (crown >= 3.6) {
        const tree = piece("entry-tree"+String(side),x,(through+z+short/2)/2,crown,crown,
          courtTrees(side === hand,0.37 * crown,true));
        if (tree) slots.push(tree);
      }
      const spare = width / 2 - long / 2 - Math.abs(rearOffset) - 0.38;
      if (spare >= 4.8 && (side !== hand || draw("grove") < (lot.context.urbanDetail ?? 1))) {
        const shade = piece("shade"+String(side),side*(width / 2 - spare / 2 - 0.1),rear + side,
          spare,spare,courtTrees(side !== hand,0.37 * spare,true));
        if(shade) slots.push(shade);
      }
    }
    homes.push({stock:home.id,walk:named(side ? "walk"+String(side) : "cross"),doorPaths});
  }
  const cutSide: -1 | 1=hand===1?-1:1;
  // Derive the land programme from installed apartment and door slots.
  // The road cut is not regenerated, and no part moves when this receipt
  // is added. Other housing layouts can produce the same graph later.
  const sharedCourt:SharedResidentialCourt={
    kind:"closed-residential",receiving:gate,crossing:named("cross"),
    parkingSideWalk:named("walk"+String(cutSide)),exits,homes,
  };
  slots[0]={...drive,gate,sharedCourt};

  const pocket = surface && innerYard(lot, input, surface, slots, rise, c => allowed(c, lot));
  return pocket ? [...slots.filter(s => s.id !== pocket.replacedShade), ...pocket.slots] : slots;
}
