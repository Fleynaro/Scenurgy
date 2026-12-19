import type { Asset, Context } from "../contracts";
import type { Parcel } from "./frontage";
import { offset, relative } from "./metric";
import type { Slot } from "./pockets";
import { productionStockId, productionYardStock } from "./industrial-production-stock";

const tag = ":production-works:";
const driveSuffix = tag + "approach";
const fenceTag = tag + "perimeter:";
const hallSuffix = tag + "hall";

/** @param id - Stable stock address. @returns Whether this is the one
 * private vehicle throat of an admitted production site. */
export const productionApproachId = (id: string) => id.endsWith(driveSuffix);

/** @param id - Stock address. @returns Whether this stock is a required
 * perimeter course for native bounds/parts verification. */
export const productionPerimeterId = (id: string) => id.includes(fenceTag);

/** @param id - Stock address. @returns Whether the body owes real
 * industrial opening, roof, and service details before opening this site. */
export const productionHallId = (id: string) => id.endsWith(hallSuffix);

/** @param lot - Authored production parcel, +Z to the signed street.
 * @param coat - One regional fabrication supplier key, shared across seams.
 * @param heavy - Choose cast perimeter stock for a heavy courtyard, rather than generic steel everywhere.
 * @param staff - Separate factory staff walkway centre (m), when one exists.
 * @param address - Stable occurrence suffix for this set of boundary courses.
 * @returns Native cast or rolled steel courses inside the lease, with openings
 * only for the certified entrances. No closed leaf crosses an active throat. */
export function workyardPerimeter(lot: Parcel, coat: number, staff: number|undefined,
  heavy: boolean, address = fenceTag): Slot[] {
  const { id, width, depth, at, yaw } = lot;
  const half = width / 2 - .36, front = depth / 2 - .64, back = -depth / 2 + .26;
  const throat = 3.8; // Existing apron drawing uses a 6.4 m feed; posts stay outside it.
  const metal = coat < .34 ? 0x637371 : coat < .67 ? 0x6a6e71 : 0x635e51;
  const stockHeight = coat < .5 ? 2.12 : 2.26;
  const cast = heavy || coat < .23;
  const post = cast ? .22 : .14;
  const panelPattern = cast ? coat < .72 ? "precast-rhombus" : "precast-flat" : "standard";
  const result: Slot[] = [];
  /** @param kind - Persistent semantic edge, not its material.
   * @param x - Span midpoint in the private lot frame (m).
   * @param z - Span midpoint toward the certified road (m).
   * @param run - Available physical length envelope (m).
   * @param side - Longitudinal courses are rotated 90° in the same frame.
   * @param turn - Which way the visible mould faces; posts remain vertical. */
  const courses = (kind: string, x: number, z: number, run: number, side = false, turn = 0) => {
    // The survey allows at most five native bays. Divide the complete run
    // first so missing panels don't appear on a wide factory or at Far.
    const sections = Math.ceil(run / 15.5), span = run / sections;
    const bays = Math.ceil(span / 3.15);
    const pitch = Math.floor((span - (post * 1.22 + .018)) / bays * 100) / 100;
    for (let n = 0; n < sections; ++n) {
      const centre = (n + .5) * span - run / 2;
      result.push({
        id: id + address + kind + ":" + String(n),
        at: offset(at, yaw, x + (side ? 0 : centre), z + (side ? centre : 0)),
        width: side ? .5 : span, depth: side ? span : .5,
        turn, step: 0,
        tightCrop: true, streetside: "local",
        options: [{ classId: "fence", params: {
          survey: "[]", corner: 0, rise: 0, bays, pitch,
          height: stockHeight, post, postRound: false, capRise: cast ? .04 : 0,
          // Standard steel is the ordinary native default and its adapter
          // deliberately drops inactive mould controls. Only pin a cast panel.
          ...(cast && { panelPattern, concrete: 0xa8a49a, panelThickness: .13,
            panelRelief: .06, panelColumns: 7, panelRows: 4, reverseRelief: false }),
          postStock: "metal", railStock: "metal", picketStock: "metal", metal,
          // Nominal broad steel sheets with edge joints, not garden pickets.
          plinth: 0, rails: 2, pickets: 1, fill: coat < .5 ? .96 : .92,
          arch: 0, pointed: 0, trimRings: false, medallions: 0, variation: 0,
          gate: false, opening: 0, damage: 0, braces: false,
        } }],
      });
    }
  };
  courses("back", 0, back, 2 * half - .32, false, Math.PI);
  for (const sign of [-1, 1]) {
    const k = sign === -1 ? "west" : "east";
    courses(k, sign * half, (front + back) / 2, front - back, true, sign * Math.PI / 2);
    // Separate metal courses leave two genuine gaps: one for the signed
    // truck lane and one for the certified staff passage. Neither has a
    // decorative closed leaf or a collider spanning its opening.
    const low = sign < 0 ? -half + .18 : throat;
    const high = sign < 0 ? -throat : half - .18;
    const spans = staff !== undefined && staff > low && staff < high ?
      [[low, staff - 1.08], [staff + 1.08, high]] : [[low, high]];
    for (const [i, [a, b]] of spans.entries()) {
      if (a === undefined || b === undefined || b - a < 1.5) continue;
      courses(k + "-head-" + String(i), (a + b) * .5, front, b - a);
    }
  }
  return result;
}

/** @param lot - Full original industrial lot, after signed access/grade,
 * property boundary, reserved-object checks and use/era admission.
 * @param c - Effective context at the lot pivot. Explicit zero means no
 * production facility; do not remove the ordinary logistics/repair fallback.
 * @param pick - Semantic key to deterministic per-lot variation; never LOD,
 * preview request, city name, seed table or bounding-page keyed.
 * @param back - Inside yard rear edge (m).
 * @param padWidth - Certified clear apron span (m).
 * @param rise - Same support plane as the original loading bay (m).
 * @param apron - Native construction of the single real road crossing.
 * @param staffRoute - Certified cut-through partner in the same apron; no invented street.
 * @returns A production proposal only if the hall, loading area, perimeter,
 * and chosen service plant all fit. The caller validates every native asset
 * and keeps the original twin workyard if any geometry or road rejects. */
export function productionCourt(
  lot: Parcel, c: Context, pick: (key: string) => number,
  back: number, padWidth: number, rise: number,
  apron: (head: number, suffix: string) => Slot,
  staffRoute: (hall: Slot, pad: Slot) => readonly [Slot, Slot],
): readonly Slot[] | undefined {
  const strength = c.industry ?? .5;
  if (c.landUse !== "industrial" || strength <= 0 ||
      pick("production") >= .23 + .71 * strength) return;
  const { at, yaw, id, depth } = lot;
  // Industry intensity expresses the likelihood of an actual works, not
  // the process or shape. Older, capital-intensive districts can inherit
  // high bay activity; younger business districts lean toward light stock.
  const tall = pick("process") < .37 + .10 * (1 - (c.cost ?? .48));
  const old = pick("fabric") >= (c.cost ?? .48);
  const x = (pick("working-side") < .5 ? -1 : 1) * (tall ? .8 : 1.3);
  const width = Math.min(37, Math.floor(padWidth * (tall ? .74 : .79) * 2) / 2);
  // A rear extraction tower is useful on deeper heavy-production lots,
  // not tacked onto every roof. Derive a separate occupied strip from
  // the measured hall, stack radius, and actual service-rack projection.
  const auxiliary = tall && depth >= 36.5 && pick("extraction") < .84;
  const rear = auxiliary ? 6.8 : 1.0;
  const head = depth / 2 - 2.25;
  const frontBay = tall ? 8.55 : 9.05;
  const hallDepth = Math.min(28, Math.floor((head - back - rear - .72 - frontBay) * 2) / 2);
  if (width < 23 || hallDepth < 18 || Math.abs(x) + width / 2 + .72 > padWidth / 2 ||
      depth < 32.5) return;
  const body: Slot = {
    id: id + hallSuffix,
    at: offset(at, yaw, x, back + rear + hallDepth / 2),
    width: width + 1.44, depth: hallDepth + 2 * Math.max(rear + .6, tall ? 2.45 : 2.15),
    step: rise, horizonMass: true,
    options: [{ classId: "industrial", providerId: "buildings.industrial", params: {
      purpose: tall ? "factory" : "fabrication",
      width, depth: hallDepth, profile: "rect", floors: 1, bodies: 1,
      storeyHeight: tall ? 7.7 + 1.4 * pick("clearance") : 5.9 + .8 * pick("clearance"),
      wallThickness: .25, enclosure: "closed", interior: false,
      gates: width >= 28 ? 2 : 1, docks: 0, openGates: .6,
      gateSystem: old ? "roller" : "sectional", gateWidth: tall ? 5.1 : 4.65,
      gateHeight: tall ? 4.7 : 4.1, canopy: tall ? .72 : .52, bollards: true,
      cladding: old ? "brick" : "metal",
      roof: tall ? "monitor" : "sawtooth",
      roofBays: tall ? 2 + Math.floor(2 * pick("trusses"))
        : 4 + Math.floor(2 * pick("trusses")),
      transverseRoof: !tall && pick("ridge-direction") < .5,
      pitch: tall ? .62 : .34, overhang: .21, roofVents: tall ? .82 : .48,
      trusses: tall ? .82 : .68, skylights: tall ? .69 : .82,
      glazing: tall ? .48 : .56, clerestory: tall ? .53 : .22,
      windowSystem: old ? "grid" : "strip",
      bayPitch: tall ? 6.8 : 5.2, bracing: .38, lighting: .55,
      soviet: old ? .58 : .25, modern: old ? .16 : .72,
      stacks: auxiliary ? 1 : 0, stackHeight: 16.7 + 4.2 * pick("flue"),
      stackRadius: .62, stackPattern: old ? "brick" : "metal",
      stackGallery: false, stackBands: 0, tower: "none", pipes: 0,
      serviceSpacing: 1.8, tanks: 0, silos: 0, abandonment: 0, panelLoss: 0,
    } }],
  };
  const [hall, paved] = staffRoute(body, apron(head, driveSuffix));
  const staff = paved.options[0]?.params?.staffX;
  if (typeof staff !== "number") return;
  const yard = productionYardStock(lot, head, staff, rise, tall, pick);
  if (!yard.some(s => s.options[0]?.classId === "pipe-section") ||
      !yard.some(s => s.options[0]?.classId === "service-cabinet")) return;
  return [hall, paved, ...workyardPerimeter(lot, pick("fence-fabric"), staff, tall), ...yard];
}

/** @param item - Fitted native provider output; bounds are checked by the
 * parcel. @param hall - Match a production hall rather than a boundary course.
 * @returns Whether actual authored mesh faces carry the promised
 * construction, not just `purpose` or fence labels. */
export function productionBuilt(item: Asset, hall: boolean) {
  const parts = item.meshes.flatMap(m => m.surfaces?.filter(s => s.indexCount > 0).map(s => s.part) ?? []);
  return hall
    ? item.providerId === "buildings.industrial" &&
        (item.params.purpose === "factory" || item.params.purpose === "fabrication") &&
        parts.some(p => p.endsWith(".entry.jambA")) &&
        parts.some(p => p.endsWith(".entry.jambB")) &&
        parts.some(p => p.includes(".roof") || p.startsWith("roof")) &&
        (item.params.stacks === 0 || parts.some(p => p.startsWith("chimney")))
    : parts.some(p => p.startsWith("pier.")) && parts.some(p => p.startsWith("panel."));
}

/** @param plans - Whole production lot after surface, road, and zoning survey.
 * @param stock - Native indexed hulls and perimeter courses from the providers.
 * @param yaw - Common lot facing (radians).
 * @returns All parts contained in the admitted lot, with the truck throat
 * free. Use actual transformed bounds as an independent check of the slot. */
export function productionJoint(plans: readonly Slot[], stock: ReadonlyMap<string, Asset>, yaw: number): boolean {
  const approach = plans.find(slot => productionApproachId(slot.id));
  const controls = approach?.options[0]?.params;
  if (!approach || !controls) return false;
  const reach = Number(controls.apron);
  const half = (Number(controls.padWidth) + 1.12) / 2;
  const depth = Number(controls.depth) - reach;
  const front = depth / 2 - reach / 2;
  const staff = Number(controls.staffX);
  if (!Number.isFinite(front + depth + half + staff)) return false;
  for (const slot of plans) {
    if (slot === approach) continue;
    const asset = stock.get(slot.id);
    if (!asset) return false;
    const pivotYaw = yaw + (slot.turn ?? 0) - (asset.frontYaw ?? 0);
    const pivot = offset(slot.at, pivotYaw, -(asset.anchor?.x ?? 0), -(asset.anchor?.z ?? 0));
    const box = [asset.min.x, asset.max.x].flatMap(x => [asset.min.z, asset.max.z]
      .map(z => relative(approach.at, yaw, offset(pivot, pivotYaw, x, z))));
    if (box.some(({x,z}) => Math.abs(x) > half - .035 || z < front - depth + .035 || z > front - .035))
      return false;
    if (productionPerimeterId(slot.id)) {
      // A misoriented course or pier is not allowed to spend the usable
      // seven metre throat while nominal geometry still reports a gap.
      const enters = Math.max(...box.map(p => p.z)) > front - .94;
      const lo = Math.min(...box.map(p => p.x)), hi = Math.max(...box.map(p => p.x));
      if (enters && (lo < 3.53 && hi > -3.53 || lo < staff + .86 && hi > staff - .86))
        return false;
    }
    if (productionStockId(slot.id)) {
      const lo = Math.min(...box.map(p => p.x)), hi = Math.max(...box.map(p => p.x));
      if (!(hi < -9.24 || lo > 9.24) || (lo < staff + 1.05 && hi > staff - 1.05) ||
          Math.abs(asset.min.y) > .001)
        return false;
    }
  }
  return true;
}
