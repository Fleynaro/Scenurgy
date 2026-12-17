import { shrub } from "@scenurgy/nature-pack/understory";
import type { Asset, Context, PageInput, Surface, XZ } from "../contracts";
import { dice, owner } from "../core";
import type { Parcel } from "./frontage";
import { innerYardStockFits } from "./inner-yard";
import { estateApronCuts, estateApronLayout, type ApronUse } from "./estate-apron";
import { corners, offset } from "./metric";
import type { Kind, Slot } from "./pockets";

export const reservedCourt = ":reserved-court:";
const excluded = ["industrial", "service"] as const;
const gap = 0.22;
const shellHalfRun = 11.3;

type Box = { x: number; z: number; width: number; depth: number };
export type CourtProgramme = { rear: number; front: number; wingZ: number; kind: "family" | "mobility"; stock: readonly Slot[] };
const activeContext = (c: Context, lot: Parcel) => c.region === "russia" &&
  (c.era === undefined || c.era === "modern") &&
  (c.landUse === undefined || c.landUse === "mixed" || c.landUse === "residential") &&
  (c.density ?? lot.density) >= 0.63 && (c.centrality ?? lot.centerScore) < 0.75 &&
  (c.urbanDetail ?? 1) >= 0.64 && (c.industry ?? 0) < 0.45;

/** Round ornamental variation to checked supplier controls before asking
 * the atomic assembler to resolve it. Use the actual field's minimum and
 * step so a future stock edition cannot turn a gentle height roll into
 * a partially installed playground. */
function lowGrowth(height: number, radius: number, flowers: number): Kind | undefined {
  const requested = { height, radius, flowers };
  const params: Record<string, number> = {};
  for (const [name, value] of Object.entries(requested)) {
    const field = shrub.gallery.fields.find(f => f.key === name);
    if (!field || field.kind !== "range" || !Number.isFinite(field.step) || field.step <= 0) return;
    const steps = Math.floor((field.max - field.min) / field.step + 1e-7);
    const k = Math.max(0, Math.min(steps, Math.round((value - field.min) / field.step)));
    params[name] = Number((field.min + k * field.step).toFixed(8));
  }
  return { classId: "shrub", params };
}

/** Reserve the destination and full-width pedestrian course before siting
 * the wings. A rear playground is not leftover space after two stock draws.
 * The variant never takes an existing signed motor lease: parking belongs
 * to a separately certified receiving road and is not a fallback use. */
export function reserveCourtProgramme(
  lot: Parcel, input: PageInput, surface: Surface, rise: number, spine: number, spineX: number,
): CourtProgramme | undefined {
  if (lot.driveFront || lot.courtLink || lot.green || lot.returns.length ||
      lot.bench || lot.terraceCourt || lot.recreation || lot.width < 35 || lot.depth < 32 ||
      !activeContext(lot.context, lot) || Math.abs(rise - 0.23) > 1e-6) return;
  const seed = input.map.seed, root = lot.id + reservedCourt;
  const draw = (k: string) => dice(seed, root + k);
  if (lot.context.landUse !== "residential" && draw("choice") > (lot.townGrain === "estate" ? 0.74 : 0.43))
    return;
  const origin = owner(lot.at), y = surface.groundAt(lot.at);
  if (!Number.isFinite(y)) return;
  const at = (x: number, z: number) => offset(lot.at, lot.yaw, x, z);
  const same = (p: XZ) => {
    const page = owner(p);
    return page.x === origin.x && page.z === origin.z;
  };
  function admit(box: Box) {
    if (Math.min(box.width, box.depth) < 1 ||
        Math.abs(box.x) + box.width / 2 > lot.width / 2 - gap + 1e-6 ||
        Math.abs(box.z) + box.depth / 2 > lot.depth / 2 - gap + 1e-6) return false;
    const centre = at(box.x, box.z), ring = corners(centre, lot.yaw, box.width, box.depth);
    if (!ring.every(same) || input.protectedLand?.(ring) || input.landUseOverlap?.(ring, excluded)) return false;
    const nx = Math.ceil(box.width / 1.4), nz = Math.ceil(box.depth / 1.4);
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const p = at(box.x + box.width * (i / nx - .5), box.z + box.depth * (j / nz - .5));
      if (!activeContext(input.contextAt(p), lot) || surface.waterAt(p) !== undefined ||
          surface.wetDistance(p) < 2 || Math.abs(surface.groundAt(p) - y) > 1e-3 ||
          Math.abs(surface.urbanLiftAt?.(p) ?? 0) > 1e-3 ||
          Math.abs(surface.urbanReliefAt?.(p) ?? 0) > 1e-4) return false;
    }
    return true;
  }
  const rear = -lot.depth / 2 + 0.72;
  const toFront = lot.depth / 2 - gap;
  const first = draw("play bank") < .5 ? -1 : 1;
  const stockSlot = (id: string, box: Box, kind: Kind, step = 0, turn = 0): Slot => ({
    id: root + id, at: at(box.x, box.z), width: box.width, depth: box.depth,
    options: [kind], step, turn,
  });
  /** A nominal side approach has a 2.2 m opening into the pad. The cut
   * may relieve its corners, never take that opening or any furniture box.
   * @param box - Previously admitted full pad, in the lot frame.
   * @param side - Direction away from the intact spine.
   * @returns The local pedestrian arrival strip, not a drive aisle. */
  const sideEntry = (box: Box, side: number): Box => ({
    x: box.x - side * (box.width / 2 - 0.90), z: box.z, width: 1.80, depth: 2.20,
  });
  /** @param id - Stable compound child role.
   * @param box - Previously admitted full pad; still owns every removed corner.
   * @param use - Visible destination purpose, distinct from the access spine.
   * @param side - Orientation relative to the receiving footway.
   * @param keep - Actual original use/entry footprints in the same metres.
   * @returns A native use-specific apron. A full rectangle keeps its original
   * capacity when equipment or pedestrian arrivals leave no useful cut. */
  const paving = (id: string, box: Box, use: ApronUse, side: number, keep: readonly Box[]) => {
    const [sw, nw, ne, se] = estateApronCuts(box, use, side < 0 ? -1 : 1, keep) ?? [0, 0, 0, 0];
    return stockSlot(id, box, { classId: "public-paving", params: {
      width: box.width, depth: box.depth, rise, layout: estateApronLayout, use, sw, nw, ne, se,
    } });
  };
  function spineFrom(start: number): Box {
    return { x: spineX, z: (start + toFront) / 2, width: spine, depth: toFront - start };
  }

  // A connected address in the denser, more central belt gets an empty
  // bike bay and a transverse quiet end. A family play court uses two
  // opposing banks, below. Leaving a play destination out is deliberate:
  // bicycle carrying space and a bench never borrow a swing's footprint.
  const centrality = lot.context.centrality ?? lot.centerScore;
  // A narrower deep court has room to handle bicycles in line, without
  // borrowing from the door axis. More central/dense estates can also
  // nominate the type; it must still pass the very same full lease.
  const linearBank = lot.depth >= 35 && lot.depth - lot.width >= 0.6;
  const commuter = linearBank || centrality >= .49 || (lot.context.density ?? lot.density) >= .75;
  if (commuter) {
    const quietDepth = 2.8;
    const arrival = rear + quietDepth;
    const front = arrival + .55 + 3.62;
    const wingZ = front + .48 + shellHalfRun;
    if (wingZ + shellHalfRun <= lot.depth / 2 - .56) {
      const quiet = { x: spineX, z: rear + quietDepth / 2, width: 7.4, depth: quietDepth };
      for (const direction of [first, -first]) {
        const bayWidth = lot.width >= 38 && lot.depth >= 34 ? 5.6 : 4.85;
        const x = spineX + direction * (spine + bayWidth) / 2;
        const bay = { x, z: front - 1.81, width: bayWidth, depth: 3.62 };
        const hedge = { x: spineX - direction * 4.78, z: quiet.z + .05, width: 1.85, depth: 2.16 };
        if (![quiet, bay, hedge, spineFrom(arrival)].every(admit)) continue;
        const wheel = { x: x + direction * (bayWidth / 2 - 1.31), z: bay.z, width: 2.50, depth: 3.2 };
        const seat = { x: spineX + direction * 2.52, z: rear + .79, width: 2.18, depth: 1.18 };
        const raised = { x: -direction * .19 + hedge.x, z: hedge.z, width: 1.52, depth: 1.84 };
        const hedgeStock = lowGrowth(.82 + .24 * draw("sheltered hedge"), .63, .012);
        if (!hedgeStock) continue;
        const tEntry = { x: spineX, z: quiet.z + quietDepth / 2 - 0.71, width: spine, depth: 1.42 };
        return { rear: arrival, front, wingZ, kind: "mobility", stock: [
          paving("bike-course", bay, "bikes", direction, [sideEntry(bay, direction), wheel]),
          paving("quiet-end", quiet, "rest", direction, [tEntry, seat]),
          // Hoop stock is rotated perpendicular to the pedestrian branch.
          // This padded slot reserves carried-bike work space rather than
          // placing a bicycle object or recoding the yard as a garage.
          stockSlot("cycle-rack", wheel, { classId: "cycle-rack", params: {
            hoops: bayWidth >= 5.2 ? 4 : 3, spacing: .70, depth: .73,
            offset: 0, stripe: .14, tie: .35, height: .78,
          } }, rise, direction * Math.PI / 2),
          stockSlot("end-seat", seat, { classId: "bench", params: {
            places: 3, gap: 0, shell: "wood", armEnds: true,
          } }, rise),
          stockSlot("green-edge", raised, hedgeStock),
        ] };
      }
    }
  }
  // The widest dry lease admits two separately reserved play envelopes.
  // Moderate lots still get two programmes, but only one active structure.
  for (const paired of [true, false]) {
    if (paired && (lot.width < 37 || lot.depth < 34)) continue;
    const d = paired ? 7.45 : 6.45, playW = paired ? 7.6 : 5.55, quietW = paired ? 5.65 : 4.65;
    const front = rear + d;
    const wingZ = front + 0.48 + shellHalfRun;
    if (wingZ + shellHalfRun > lot.depth / 2 - 0.56) continue;
    for (const sign of [first, -first]) {
      const playX = spineX + sign * (spine + playW) / 2;
      const quietX = spineX - sign * (spine + quietW) / 2;
      const pivotZ = rear + d / 2;
      const play = { x: playX, z: pivotZ, width: playW, depth: d };
      const quiet = { x: quietX, z: pivotZ, width: quietW, depth: d };
      if (!admit(play) || !admit(quiet) || !admit(spineFrom(rear))) continue;
      const stock: Slot[] = [];
      const add = (id: string, box: Box, kind: Kind, step = 0, turn = 0) => {
        stock.push(stockSlot(id, box, kind, step, turn));
      };
      const quietD = 3.45;
      const landing = { ...quiet, z: front - quietD / 2 - .52, depth: quietD };
      const equipment: Array<{ id: string; footprint: Box; kind: Kind }> = [];
      const aged = draw("upkeep") > 0.32 + 0.57 * (lot.context.cost ?? .46);
      const finish = { frame: "metal", metal: aged ? 0x516c75 : 0x336586,
        trim: aged ? 0xb49e69 : 0xd5b35a, wear: aged ? 0.42 : 0.13 };
      const climb = { classId: "climbing-frame", params: { ...finish, radius: .93,
        height: 1.38, sides: 7, tiers: 3, alternate: true } } satisfies Kind;
      const swing = { classId: "swing", params: { ...finish, seats: 1, width: .53, gap: .52,
        height: 2.19, spread: .84, back: .24, swing: 0, seatStock: aged ? "timber" : "pad" } } satisfies Kind;
      // Leave the aisle along the spine untouched. The swing's swept
      // depth is 4.8 m, not its idle picture; a climbing footprint is separate.
      if (paired) {
        equipment.push(
          { id: "swing", footprint: { x: playX + sign * 1.68, z: pivotZ - .35, width: 2.66, depth: 4.8 }, kind: swing },
          { id: "climb", footprint: { x: playX - sign * 1.36, z: pivotZ + .38, width: 2.64, depth: 2.66 }, kind: climb },
        );
      } else if (draw("active form") < .55) {
        equipment.push({ id: "swing",
          footprint: { x: playX + sign * 1.11, z: pivotZ - .33, width: 2.62, depth: 4.8 }, kind: swing });
      } else {
        equipment.push({ id: "climb",
          footprint: { x: playX + sign * 1.10, z: pivotZ + .18, width: 2.62, depth: 2.72 }, kind: climb });
      }
      // The quiet bay shares only the spine edge. Its bench sits outboard
      // and has a 2m clear approach; the planted screen sits on original ground.
      const seat = { x: quietX - sign * (quietW / 2 - .72), z: landing.z, width: 1.1, depth: 2.55 };
      stock.push(
        paving("play-course", play, "play", sign, [sideEntry(play, sign), ...equipment.map(p => p.footprint)]),
        paving("quiet-course", landing, "rest", -sign, [sideEntry(landing, -sign), seat]),
      );
      for (const { id, footprint, kind } of equipment) add(id, footprint, kind, rise);
      add("seat", seat, { classId: "bench", params: { places: 3, gap: 0, shell: "wood", armEnds: true } },
        rise, -sign * Math.PI / 2);
      const soilZ = rear + (d - quietD - .52) / 2;
      const pair = [-1, 1].map(n => lowGrowth(
        .72 + draw("canopy " + String(n)) * .23, .61 + draw("shrub " + String(n)) * .08, .025,
      ));
      if (pair.some(plant => !plant)) continue;
      for (const [i, n] of [-1, 1].entries()) {
        const plant = pair[i];
        if (!plant) continue;
        add("shrub" + String(n), { x: quietX + n * 1.04, z: soilZ + n * .21, width: 1.81, depth: 1.82 }, plant);
      }
      return { rear, front, wingZ, kind: "family", stock };
    }
  }
  return;
}

/** Resolve the whole reserved programme before the normal crop emits a
 * slab, apartment, prop or changed path. No failed stock can orphan a spur. */
export function reservedCourtStockFits(slot: Slot, asset: Asset): boolean {
  if (slot.options[0]?.classId === "apartment") {
    // The supplier’s native envelope and measured stairs were already
    // checked through regionalSkyline/panelDoors for this exact request.
    return asset.providerId === slot.options[0].providerId && asset.meshes.some(m => m.indices.length > 0);
  }
  return innerYardStockFits(slot, asset);
}
