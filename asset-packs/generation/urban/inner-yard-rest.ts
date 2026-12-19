import type { Asset, Context, PageInput, Surface } from "../contracts";
import { boundsOf, dice, owner } from "../core/geometry";
import { touches } from "../core/spatial";
import type { Parcel } from "./frontage";
import { innerYardPocket } from "./inner-yard";
import { corners, offset, relative } from "./metric";
import type { Kind, Slot } from "./pockets";

export const innerYardRest = ":inward-block:resident-edge:";
const blocked = ["industrial", "service"] as const;
const epsilon = 1e-5;
type Box = { x: number; z: number; width: number; depth: number };
const clears = (a: Box, b: Box, margin: number) =>
  Math.abs(a.x - b.x) >= (a.width + b.width) / 2 + margin - epsilon ||
  Math.abs(a.z - b.z) >= (a.depth + b.depth) / 2 + margin - epsilon;
const suitable = (c: Context) =>
  c.region === "russia" &&
  (c.era === undefined || c.era === "modern") &&
  (c.urbanDetail ?? 1) >= 0.76 &&
  c.density !== 0 &&
  c.landUse !== "service" &&
  c.landUse !== "industrial";

/** Reuse the already resolved, flat residential floor. Neither this quiet
 * programme nor a missing supplier can move a building, a curb or a path.
 * Only actual spare floor off the play and arrival leases may host anything. */
export function innerYardRestSlots(
  lot: Parcel,
  input: PageInput,
  surface: Surface,
  slots: readonly Slot[],
  stock: ReadonlyMap<string, Asset>,
): readonly Slot[] {
  if (!suitable(lot.context)) return [];
  const root = lot.id + innerYardPocket;
  const find = (name: string) => slots.find((s) => s.id === root + name);
  const pad = find("play-surface"),
    lane = find("walk"),
    field = find("play-equipment"),
    bench = find("seat");
  if (!(pad && lane && field && bench) || ![pad, lane, field, bench].every((s) => stock.has(s.id)))
    return [];
  const slab = stock.get(pad.id);
  if (!slab || slab.providerId !== "base.public-paving") return [];
  const base = surface.groundAt(pad.at),
    site = owner(pad.at);
  if (!Number.isFinite(base)) return [];
  const box = (s: Slot): Box => ({
    ...relative(pad.at, lot.yaw, s.at),
    width: s.width,
    depth: s.depth,
  });
  const absolute = (b: Box) => offset(pad.at, lot.yaw, b.x, b.z);
  const padWidth = pad.width,
    padDepth = pad.depth;
  const carried = slots.filter((s) => ![pad, bench].includes(s)).map(box);
  const play = box(field),
    seat = box(bench);
  // Keep the incoming strip by the building continuous past the ENTIRE use/
  // swing envelope, rather than measuring empty ground between idle polygons.
  const inside = (pad.width - play.width) / 2 - Math.abs(play.x);
  if (inside < 1.3) return [];
  const draw = (tag: string) => dice(input.map.seed, lot.id + innerYardRest + tag);

  const outboard = relative(lot.at, lot.yaw, pad.at).x < 0 ? -1 : 1;

  function admit(b: Box) {
    if (
      Math.abs(b.x) + b.width / 2 > padWidth / 2 - 0.1 ||
      Math.abs(b.z) + b.depth / 2 > padDepth / 2 - 0.1 ||
      !carried.every((s) => clears(b, s, 0.16))
    )
      return false;
    const at = absolute(b),
      ring = corners(at, lot.yaw, b.width, b.depth);
    if (
      input.protectedLand?.(ring) ||
      input.landUseOverlap?.(ring, blocked) ||
      input.reservations.some((r) => touches(r.bounds, boundsOf(ring)))
    )
      return false;
    return [at, ...ring].every((p) => {
      const page = owner(p);
      return (
        page.x === site.x &&
        page.z === site.z &&
        suitable(input.contextAt(p)) &&
        surface.waterAt(p) === undefined &&
        surface.wetDistance(p) >= 2 &&
        Math.abs(surface.groundAt(p) - base) <= 1e-3 &&
        Math.abs(surface.urbanLiftAt?.(p) ?? 0) <= 1e-3 &&
        (surface.urbanReliefAt?.(p) ?? 0) <= 1e-4
      );
    });
  }
  const x = outboard * (pad.width / 2 - 0.62);
  const organic = draw("bed proportion") >= 0.48;
  const depth = organic ? 1.58 : 1.26;
  const stagger = 0.12 + 0.12 * draw("bed offset");
  // An especially broad pad can support three individual beds. The
  // shared path and its light remain untouched; try a shorter arrangement
  // if any station of the larger one is unsupported.
  const reach = 0.22 + 0.022 * draw("band reach");
  const layouts = [
    ...(inside >= 1.7
      ? [
          [-reach * padDepth, stagger * 0.2, (reach - 0.012) * padDepth].map((z, i) => ({
            x: x + outboard * (i === 1 ? 0.07 : 0),
            z,
            width: 0.8,
            depth: i === 1 ? 1.3 : 1.65,
          })),
        ]
      : []),
    [-1, 1].map((n) => ({
      x: x + outboard * (n === 1 ? 0.05 : 0),
      z: n * (depth / 2 + 0.42) - stagger,
      width: 0.8,
      depth: depth + 0.18,
    })),
  ];
  for (const beds of layouts) {
    if (
      !beds.every(
        (b, i) =>
          admit(b) &&
          clears(b, seat, 0.28) &&
          beds.slice(i + 1).every((other) => clears(b, other, 0.46)),
      )
    )
      continue;
    const weather = input.contextAt(pad.at);
    const winter = (weather.winter ?? 0) > 0.52 || (weather.snow ?? 0) > 0.4;
    const masonry = draw("bed stock") > 0.59;
    return beds.map((bed, i): Slot => {
      const offer: Kind = {
        classId: "planter",
        providerId: "streetscape.planter",
        params: {
          width: 0.62,
          depth: Number((bed.depth - 0.18 - 0.04 * (i % 2)).toFixed(2)),
          height: masonry ? 0.34 : 0.29,
          round: false,
          wall: masonry ? "stone" : "wood",
          ribs: 0,
          bands: masonry ? 2 : 1,
          density: 0.56,
          clumps: winter ? 4 : organic ? 8 : 6,
          spread: 0.08,
          growth: winter ? 0.18 : 0.28,
          flowering: winter ? 0 : 0.54,
          drop: winter ? 0.72 : 0.17,
        },
      };
      return {
        id: lot.id + innerYardRest + "bed." + i,
        at: absolute(bed),
        width: bed.width,
        depth: bed.depth,
        options: [offer],
        step: slab.max.y,
      };
    });
  }
  return [];
}
