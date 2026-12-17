import type { Context, PageInput, Surface } from "../contracts";
import { boundsOf, dice, owner } from "../core/geometry";
import { touches } from "../core/spatial";
import { estateApronCuts, estateApronLayout, type ApronBox } from "./estate-apron";
import type { Parcel } from "./frontage";
import { corners, offset, relative } from "./metric";
import type { Kind, Slot } from "./pockets";

export const cornerResidents = ":corner-court:residents:";
const rise = 0.23;
const blocked = ["industrial", "service"] as const;
const eligible = (c: Context) =>
  c.region === "russia" &&
  (c.era === undefined || c.era === "modern") &&
  (c.urbanDetail ?? 1) >= 0.72 &&
  c.density !== 0 &&
  c.landUse !== "industrial" &&
  c.landUse !== "service" &&
  (c.industry ?? 0) < 0.45;
const independent = (a: ApronBox, b: ApronBox, gap: number) =>
  Math.abs(a.x - b.x) >= (a.width + b.width) / 2 + gap - 1e-5 ||
  Math.abs(a.z - b.z) >= (a.depth + b.depth) / 2 + gap - 1e-5;

export function cornerResidentsAnchors(lot: Parcel, slots: readonly Slot[]) {
  const name = (id: string) => slots.find((s) => s.id === lot.id + ":corner-court:" + id);
  const walk = name("walk"),
    cross = name("cross"),
    head = name("head"),
    wing = name("wing");
  return walk && cross && head && wing ? { walk, cross, head, wing } : undefined;
}

/** Recover a residents' table and garden from the unused back of an L-shaped
 * stair court. This is neither a second park nor the through entrance:
 * the opposite wing, street apron and door cross-arm retain their leases.
 * A short crosswalk joins the already approved spine onto the same slab level. */
export function cornerResidentsSlots(
  lot: Parcel,
  input: PageInput,
  surface: Surface,
  slots: readonly Slot[],
): readonly Slot[] {
  const anchors = cornerResidentsAnchors(lot, slots);
  if (
    !anchors ||
    !eligible(lot.context) ||
    lot.driveFront ||
    slots.some((s) => s.gate) ||
    anchors.walk.options[0]?.params?.rise !== rise
  )
    return [];
  const { walk, cross, head, wing } = anchors;
  const home = owner(lot.at),
    ground = surface.groundAt(walk.at);
  if (!Number.isFinite(ground)) return [];
  const box = (s: Slot): ApronBox => ({
    ...relative(walk.at, lot.yaw, s.at),
    width: s.width,
    depth: s.depth,
  });
  const absolute = (b: ApronBox) => offset(walk.at, lot.yaw, b.x, b.z);
  const occupancy = slots.filter((s) => s !== walk).map(box);
  const hand = box(head).x < 0 ? -1 : 1;
  if (box(wing).x * hand >= 0) return [];
  const courtBack = -walk.depth / 2 + 0.64;
  const courtFront = box(cross).z - cross.depth / 2 - 0.65;
  const reach = courtFront - courtBack;
  const draw = (tag: string) => dice(input.map.seed, lot.id + cornerResidents + tag);

  function admitted(b: ApronBox) {
    const centre = absolute(b);
    const local = relative(lot.at, lot.yaw, centre);
    if (
      Math.abs(local.x) + b.width / 2 > lot.width / 2 - 0.24 ||
      Math.abs(local.z) + b.depth / 2 > lot.depth / 2 - 0.24 ||
      !occupancy.every((old) => independent(b, old, 0.24))
    )
      return false;
    const ring = corners(centre, lot.yaw, b.width, b.depth),
      bounds = boundsOf(ring);
    if (
      input.protectedLand?.(ring) ||
      input.landUseOverlap?.(ring, blocked) ||
      input.reservations.some((r) => touches(r.bounds, bounds))
    )
      return false;
    const nx = Math.ceil(b.width / 1.2),
      nz = Math.ceil(b.depth / 1.2);
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= nz; j++) {
        const p = offset(centre, lot.yaw, b.width * (i / nx - 0.5), b.depth * (j / nz - 0.5));
        const page = owner(p);
        if (
          page.x !== home.x ||
          page.z !== home.z ||
          !eligible(input.contextAt(p)) ||
          surface.waterAt(p) !== undefined ||
          surface.wetDistance(p) < 2 ||
          Math.abs(surface.groundAt(p) - ground) > 1e-3 ||
          Math.abs(surface.urbanLiftAt?.(p) ?? 0) > 1e-3 ||
          (surface.urbanReliefAt?.(p) ?? 0) > 1e-4
        )
          return false;
      }
    return true;
  }
  const offer = (key: string, b: ApronBox, kind: Kind, step = 0, turn = 0): Slot => ({
    id: lot.id + cornerResidents + key,
    at: absolute(b),
    width: b.width,
    depth: b.depth,
    options: [kind],
    step,
    turn,
  });
  const larger = reach >= 9.5 && lot.width >= 37.5;
  const shapes: readonly (readonly [number, number])[] = larger
    ? [
        [7.2, 5.1],
        [6.68, 4.76],
      ]
    : [[6.68, 4.76]];
  const length = draw("connector length") < 0.58 ? 1.92 : 2.48;
  for (const [width, depth] of shapes) {
    if (reach < depth + 0.85) continue;
    // Leave the axial route open. Entry is mid-edge, not at a corner cut.
    // Choose between true front/rear alternatives in the spare aperture.
    const delta = reach - depth;
    for (const phase of draw("rear position") < 0.52 ? [0.32, 0.64] : [0.64, 0.32]) {
      const z = courtBack + depth / 2 + phase * delta;
      const branch = { x: (hand * (walk.width + length)) / 2, z, width: length, depth: 2.08 };
      const near = walk.width / 2 + length;
      const pad = { x: hand * (near + width / 2), z, width, depth };
      const landing = { x: hand * (near + 0.99), z, width: 1.98, depth: 2.08 };
      const table = { x: hand * (near + width - 1.48), z: z - 0.28, width: 2.58, depth: 2.58 };
      const planter = { x: hand * (near + 2.1), z: z + depth / 2 - 0.65, width: 1.64, depth: 0.76 };
      if (
        !admitted(branch) ||
        !admitted(pad) ||
        !independent(landing, table, 0.24) ||
        !independent(landing, planter, 0.24) ||
        !independent(table, planter, 0.24)
      )
        continue;
      const [sw, nw, ne, se] = estateApronCuts(pad, "rest", hand, [landing, table, planter]) ?? [
        0, 0, 0, 0,
      ];
      const winter = (input.contextAt(absolute(table)).winter ?? 0) >= 0.5;
      const renewed = draw("finish") < 0.36 + 0.42 * (lot.context.cost ?? 0.4);
      return [
        offer("branch", branch, {
          classId: "public-paving",
          params: {
            width: branch.width,
            depth: branch.depth,
            rise,
            side: 1,
            skew: 0,
          },
        }),
        offer("terrace", pad, {
          classId: "public-paving",
          params: {
            width,
            depth,
            rise,
            layout: estateApronLayout,
            use: "rest",
            sw,
            nw,
            ne,
            se,
          },
        }),
        offer(
          "table",
          table,
          {
            classId: "park-table",
            providerId: "streetscape.park-table",
            params: {
              seats: width >= 7.0 ? 4 : 3,
              radius: 0.48,
              seatGap: 0.35,
              back: true,
              shade: !winter && renewed,
              spread: 1.2,
              height: 2.11,
              paint: 0x5d7462,
            },
          },
          rise,
          (hand * Math.PI) / 2,
        ),
        offer(
          "garden",
          planter,
          {
            classId: "planter",
            providerId: "streetscape.planter",
            params: {
              width: 1.44,
              depth: 0.58,
              height: 0.32,
              round: false,
              wall: renewed ? "wood" : "stone",
              ribs: 0,
              bands: renewed ? 1 : 2,
              density: 0.58,
              clumps: winter ? 4 : 8,
              spread: 0.08,
              growth: winter ? 0.18 : 0.3,
              flowering: winter ? 0 : 0.52,
            },
          },
          rise,
        ),
      ];
    }
  }
  return [];
}
