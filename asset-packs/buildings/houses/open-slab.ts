import {
  steppedPitch,
  type SiteOpenSlab,
  type SiteOpenStack,
} from "@scenurgy/settlement-pack/fit-out";
import {
  projectSiteAsset,
  roadSection,
  sitePathLiftM,
  siteRangeBehavior,
  sitePalette,
  type SiteGeometry,
  type SitePoint,
  type SiteStockFrame,
  type SiteStyle,
} from "@scenurgy/settlement-pack";
import { houses } from "./symbols";
import { houseEntry, houseSlot, survey } from "./construction";
import { partitionStops, plan, deck } from "./interior/plan";
import type { Draft, Shape, V } from "./draft";
import { mesh } from "./mesh";
import { decodeHouse, type House } from "./parameters";
import { palette, substances } from "./materials";

/** @param style - Local architecture and paints. @param seed - Tint variation.
 * @returns A one-storey façade with an open structural throat. Window stops
 * use three bays on each outer wall to provide two aligned masonry seats.
 * These are potential partition contacts, not a second resident room plan.
 * Keep 1 m of stoop past the door, flush to the dry Site path. */
export function openHouse(style: SiteStyle, seed: number) {
  const { period, richness } = style;
  const colors = sitePalette(style, seed);
  const old = Math.max(0, 1 - 2 * period),
    future = Math.max(0, 2 * period - 1);
  return decodeHouse({
    interior: true,
    floors: 1,
    roomsPerFloor: 6,
    roomBias: 0,
    porch: 0,
    balcony: 0,
    plinth: sitePathLiftM,
    width: 10 + 2.4 * richness,
    depth: 12 + 2.4 * richness,
    storeyHeight: 3.2 + 0.4 * richness,
    doorWidth: 1.15 + 0.4 * richness,
    overhang: 0.42,
    pitch: 0.24 + 0.32 * old,
    modern: 1 - old - future,
    scifi: future,
    medieval: old * (1 - richness),
    gothic: old * richness,
    glazing: 0.2 + period * 0.62,
    ornament: richness,
    customColours: true,
    wallColour: colors.render,
    roofColour: colors.roof,
    trimColour: colors.roofEdge,
    accentColour: colors.accent,
  });
}

/** @param p - Open, level native shell. @param depth - The reserved lot depth in metres.
 * @param entryX - Signed station along the entry wall before cutting the opening.
 * @returns Inner section from the same plan that placed the façade piers,
 * and the actual root-local attachment used by SDK construction. The outer
 * 60 mm slab edge and 1 m projected stoop are the structural terrace contract;
 * registration is checked against emitted stock again after batching. */
export function recess(p: House, depth: number, entryX = 0): SiteOpenSlab {
  const left = partitionStops(p, "left"),
    right = partitionStops(p, "right");
  const stations = left.map(([a, b], i) => {
    if (right[i]?.[0] !== a || right[i]?.[1] !== b)
      throw RangeError("No opposed partition backing");
    return (a + b) / 2;
  });
  // Reflect the matching bay line to remove floating-point drift at the
  // one centred support quad. Do not silently snap a real asymmetry.
  for (let i = 0; i < stations.length / 2; i++) {
    const j = stations.length - 1 - i,
      a = stations[i],
      b = stations[j];
    if (a === undefined || b === undefined || Math.abs(a + b) > 1e-9)
      throw RangeError("Uncentred recess");
    stations[j] = -a;
  }
  return shellOpening(p, depth, stations, entryX);
}

/** @param p - Admitted dimensions of an empty, straight shell.
 * @param depth - The reserved grade in metres. @param stations - Only actual
 * coincident points on both wall finishes. @param entryX - Entry centre in metres.
 * @returns The shared entry throat. */
function shellOpening(
  p: House,
  depth: number,
  stations: readonly number[],
  entryX = 0,
): SiteOpenSlab {
  const { x, z } = plan(p),
    entry = houseEntry(p, houses, entryX);
  const mouth = entry.pose.position[2];
  return {
    socket: houses.key("entry"),
    entry,
    halfWidth: x,
    halfDepth: z,
    height: p.storeyHeight - deck,
    stations,
    approach: [
      ["base.stone", z, mouth + 0.06],
      ["porch.deck.stone", mouth + 0.06, mouth + 1],
      ["frontage.walk", mouth + 1, depth / 2],
    ],
  };
}

/** @param richness - Continuous native proportion control.
 * @param steps - Optional modular riser count.
 * @returns The selected structural pitch, identical for an empty stack
 * and a wing retaining its own deck plates. */
export function platePitch(richness: number, steps?: number) {
  // The native triangle cooker resolves its local vertices on a
  // 1/512 m lattice. Select a buildable storey *before* manufacturing
  // walls and partitions. This is not a post-hoc foot or proxy offset.
  const target = 2.95 + 0.35 * richness;
  return steps === undefined ? target : steppedPitch(target, 2.95, 3.3, steps);
}

/** @param style - The same native façade controls as the one-storey offer.
 * @param seed - Instance paint. @param floors - Exact storey count, not
 * a suggestion to substitute closed wings. @param steps - Optional
 * approved riser count for an actual modular flight. @returns A deeper empty shell.
 * The exterior survey still emits no native Gallery stairs or intermediate
 * decks at either Site tier. The 21 cm finish zone separates the guest's
 * soffit from the next floor. */
export function stackedHouse(
  style: SiteStyle,
  seed: number,
  floors: number,
  steps?: number,
): House {
  if (!Number.isSafeInteger(floors) || floors < 2 || floors > 4)
    throw RangeError("Not a supported stack");
  return decodeHouse({
    ...openHouse(style, seed),
    floors,
    width: 17 + 2 * style.richness,
    depth: 17 + 0.8 * style.richness,
    storeyHeight: platePitch(style.richness, steps),
  });
}

/** @param p - Open co-axial shell. @param depth - External reserved grade.
 * @returns Two candidate clear strips kept well away from window fittings.
 * The native corner staircase's 190 mm risers do not qualify as Site walks;
 * there is no second staircase, and its asymmetrical masonry seats cannot
 * grant a transverse partition through the new well. */
export function stackRecess(p: House, depth: number): SiteOpenStack {
  const h = shellOpening(p, depth, []);
  const edge = h.halfWidth - 1.55,
    width = 2.55 + 0.12 * (p.width - 17);
  return {
    ...h,
    storeys: Array.from(
      { length: p.floors },
      (_, i) => [p.plinth + i * p.storeyHeight, h.height] as const,
    ),
    wells: [
      [-edge, -edge + width],
      [edge - width, edge],
    ],
  };
}

/** @param d - One transient representation. @param base - Actual foundation box.
 * @param h - Planned recess. The original six-faced box would put a second
 * walkable surface under the fitted floor. Keep all load-bearing sides and
 * the underside; replace *only* the top by the four disjoint perimeter strips.
 * Interior panels meet the resulting rectangular hole edge-to-edge. */
function rim(d: Draft, base: Shape, h: SiteOpenSlab) {
  const [x, t, z] = base.size.map((v) => v / 2);
  if (
    !x ||
    !t ||
    !z ||
    base.center[0] ||
    base.center[2] ||
    base.options.rotateY ||
    base.id !== "base" ||
    !base.options.solid ||
    base.finish !== "stone"
  )
    throw RangeError("Unknown native foundation");
  const y = base.center[1] + t,
    low = base.center[1] - t;
  const { halfWidth: a, halfDepth: b } = h;
  if (a >= x || b >= z || Math.abs(y - h.entry.pose.position[1]) > 1e-7)
    throw RangeError("No slab seat");
  d.shapes.splice(d.shapes.indexOf(base), 1);
  const section = (u: number, v: number, Y: number): V[] => [
    [-u, Y, -v],
    [-u, Y, v],
    [u, Y, v],
    [u, Y, -v],
  ];
  const top = section(x, z, y),
    inner = section(a, b, y),
    bottom = section(x, z, low);
  const face = (normal: V, points: V[]) => {
    d.face(base.id, base.type, base.finish, normal, points);
  };
  face([0, -1, 0], bottom);
  for (const [i, p] of top.entries()) {
    const j = (i + 1) % 4,
      q = top[j],
      A = inner[i],
      B = inner[j],
      P = bottom[i],
      Q = bottom[j];
    if (!q || !A || !B || !P || !Q) throw RangeError("Open perimeter");
    face([p[0] + q[0], 0, p[2] + q[2]], [p, q, Q, P]);
    face([0, 1, 0], [p, q, B, A]);
  }
}

/** @param frame - Parent's single physical ownership frame. @param p - Validated native plan.
 * @param h - Recess and approach declaration. @param seed - Stable instance key.
 * @param pitch - Adjacent path pitch. @param access - Only a dry connected grade
 * supplies pavement. Native LOD1/2 keep the folded leaf and all exterior optics
 * but do not materialize the unrelated Gallery LOD0 room partitions. */
export function mountHouse(
  frame: SiteStockFrame,
  p: House,
  h: SiteOpenSlab,
  seed: number,
  pitch: number,
  access: boolean,
) {
  const d = survey(p, seed, frame.fine ? 1 : 2, true, undefined, h.entry.pose.position[0]);
  const base = d.shapes.find((s) => s.id === "base");
  const solids = new Set(d.shapes.filter((s) => s.options.solid).map((s) => s.id));
  if (!base || d.shapes.some((s) => s.id.startsWith("inside.")))
    throw RangeError("No empty floorplate");
  rim(d, base, h);
  const material = substances(p);
  projectSiteAsset(
    frame,
    {
      geometry: mesh(d),
      palette: palette(p),
      substances: material,
      finishPrefix: "buildings:finish.",
      solidParts: solids,
      *slots() {
        const supplied = new Set<string>();
        for (const shape of d.shapes) {
          const slot = houseSlot(shape, p, material);
          if (!supplied.has(slot.id)) {
            supplied.add(slot.id);
            yield slot;
          }
        }
      },
    },
    "buildings",
  );
  if (!access) return;
  const last = h.approach.at(-1),
    stoop = d.shapes.find((s) => s.id === "porch.deck");
  if (!last || !stoop) throw RangeError("Missing street landing");
  const [slot, from, to] = last;
  const half = roadSection(pitch).pathHalf,
    inner = Math.min(half, stoop.size[0] / 2);
  const y = stoop.center[1] + stoop.size[1] / 2;
  if (
    Math.abs(stoop.center[2] + stoop.size[2] / 2 - from) > 1e-7 ||
    to <= from ||
    y !== sitePathLiftM
  )
    throw RangeError("Unjoined street landing");
  const lane: SitePoint[] = [
    [-inner, y, from],
    [-half, y, to],
    [half, y, to],
    [inner, y, from],
  ];
  frame.mesh.face(
    frame.owner,
    slot,
    "stone",
    0xa5a499,
    lane.map((v) => frame.point(v)),
    undefined,
    undefined,
    true,
    { kind: "opaque" },
    true,
  );
}

/** @param h - Required native aperture. @param mesh - Batched, typed local geometry.
 * @param native - Require a mechanically present, opaque folded leaf in slot-aware editions.
 * @returns Whether both inner jambs and the lintel bound the SDK socket, and
 * the folded door actually clears that socket. This cannot turn a closed
 * doorway into an accepted port by declaring a generous recess. */
export function measuredEntrance(h: SiteOpenSlab, mesh: SiteGeometry, native = false) {
  const { clearance, pose } = h.entry;
  if (!clearance || h.entry.contract !== h.socket) return false;
  const [x, y, z] = pose.position;
  const tol = 0.00003,
    near = (a: number, b: number) => Math.abs(a - b) < tol;
  const half = clearance.max[0],
    head = y + clearance.max[1];
  let mask = 0,
    leaf = 0;
  for (const batch of mesh.batches)
    for (const run of batch.parts) {
      const frame = run.part.startsWith("front.f0.door.frame.");
      if (!frame && !/^front\.f0\.door\.leaf\.(?:wood|worn|dark)$/u.test(run.part)) continue;
      if (native && !frame) {
        const slot = siteRangeBehavior(batch, run);
        if (!slot.opaque || !slot.solid) return false;
      }
      for (let i = run.firstFace * 3; i < (run.firstFace + run.faceCount) * 3; i++) {
        const j = batch.indices[i];
        if (j === undefined) return false;
        const X = batch.positions[3 * j],
          Y = batch.positions[3 * j + 1],
          Z = batch.positions[3 * j + 2];
        if (X === undefined || Y === undefined || Z === undefined) return false;
        const u = X - x;
        if (!frame) {
          if (u < half - tol || Z < z || Y < y - tol || Y > head + tol) return false;
          leaf++;
        } else if (near(Z, z + clearance.min[2])) {
          if (near(Math.abs(u), half)) {
            if (near(Y, y)) mask |= u < 0 ? 1 : 2;
            if (near(Y, head)) mask |= u < 0 ? 4 : 8;
          } else if (near(Y, head) && Math.abs(u) > half) mask |= u < 0 ? 16 : 32;
        }
      }
    }
  return mask === 63 && leaf === 36;
}
