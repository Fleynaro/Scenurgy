import type { Bounds, Instance, Issue, Page, PageInput, Values, XZ } from "../contracts";
import { dice, inBounds, owner } from "../core/index";
import { expand, pointBounds, touches } from "../core/spatial";
import { offset } from "./shore";
import { placement, reaches } from "./vegetation";
import { outside, type LandSurface } from "./fields";
import type { Approach, Run } from "./access";

type Fitting = "bench" | "street-light" | "planter" | "litter-bin";
interface Pad {
  classId: Fitting;
  at: XZ;
  width: number;
  depth: number;
  params?: Values;
}
/** @param run - The upper, flat section of one walk, verified before fitting.
 * @param seed - Director's seed. @param detail - Local level of street equipment.
 * @returns Water-facing seating and a low back border. The clear through strip
 * is reserved first: never put a seat or a light on the approach itself. */
function pads(run: Run, seed: number, detail: number) {
  const { frame, a } = run;
  const result: Pad[] = [];
  const center = a.spine;
  if (center === undefined) return result;
  const roll = (key: string) => dice(seed, frame.hub + ":terrace:" + key);
  const wide = (a.side - center) * frame.wing >= 0 ? frame.wing : -frame.wing;
  for (const sign of [wide, -wide]) {
    const available = a.width + sign * (a.side - center);
    const main = sign === wide;
    const width = available - 1.56;
    if (width < 0.82 || (!main && roll("paired") > 0.91 * detail)) continue;
    const long = width > 2.45;
    const place = (
      classId: Fitting,
      side: number,
      depth: number,
      w: number,
      h: number,
      params?: Values,
    ) => {
      result.push({
        classId,
        at: offset(frame, center + sign * side, depth),
        width: w,
        depth: h,
        ...(params && { params }),
      });
    };
    const mid = 1.4 + Math.min(2.6, width) / 2;
    const seats = width >= 1.68 && (main || roll("quiet") < 0.48);
    if (seats) place("bench", mid, 34.56, Math.min(2.6, width), 1.13, { places: long ? 4 : 3 });
    if (detail > 0.28 && width > 1.7) {
      place("planter", mid, seats ? 35.85 : 35.3, Math.min(width, 2.6), seats ? 0.9 : 1.3, {
        height: 0.31,
        width: long ? 1.75 : 1.35,
        depth: 0.48,
        clumps: 8,
        blades: 4,
        growth: 0.27,
        spread: 0.13,
        flowering: 0.28,
        stone: roll("border") > 0.45 ? 0xb7aa93 : 0x958775,
        leaf: roll("bush") > 0.5 ? 0x426138 : 0x597849,
      });
    }
    if (detail > 0.45 && (width > 3.46 || (!seats && width < 1.7))) {
      const side = width > 3.46 ? available - 0.55 : 1.4 + width / 2;
      place(main ? "street-light" : "litter-bin", side, 34.87, 0.86, 0.92);
    }
  }
  return result;
}
/** @param input - Native owner and prior reservations. @param field - Terrain contacts.
 * @param access - Accepted routes, not authored outlines. @param blockers - Earlier claims.
 * @returns One owner per fitting; missing optional stock simply leaves a clear terrace. */
export async function lookouts(
  input: PageInput,
  field: LandSurface,
  access: Approach,
  blockers: (b: Bounds) => readonly string[],
) {
  const instances: Instance[] = [],
    issues: Issue[] = [],
    dependencies: Page[] = [];
  for (const run of access.runs) {
    const { frame, a } = run;
    if (a.spine === undefined) continue;
    const focus = offset(frame, a.spine, 35);
    if (outside(focus, input.bounds) > 10 || (input.crop && outside(focus, input.crop) > 10))
      continue;
    const context = input.contextAt(focus);
    if (context.density === 0 || context.era === "medieval") continue;
    const yaw = Math.atan2(-frame.nx, -frame.nz);
    const seed = input.map.seed;
    for (const [slot, pad] of pads(run, seed, context.urbanDetail ?? 1).entries()) {
      const { at: p, classId, width, depth, params } = pad;
      if (
        outside(p, input.bounds) > 2 ||
        (input.crop && (!inBounds(input.bounds, p) || outside(p, input.crop) > 2))
      )
        continue;
      const radius = Math.hypot(width, depth) * 0.5;
      if (blockers(expand(pointBounds(p), radius)).length) continue;
      const id = JSON.stringify(["lido", frame.sourceId, frame.index, frame.k, slot, classId]);
      const rise = field.groundAt(p);
      const sound = [-1, 1].every((i) =>
        [-1, 1].every((j) => {
          const side = a.spine ?? 0;
          const u = (p.x - frame.x) * frame.u + (p.z - frame.z) * frame.v;
          const t = (p.x - frame.x) * frame.nx + (p.z - frame.z) * frame.nz;
          const q = offset(frame, u + (i * width) / 2, t + (j * depth) / 2);
          return (
            Math.abs(field.groundAt(q) - rise) < 0.01 &&
            Math.abs(field.seaDistance(q) - t - (j * depth) / 2) < 0.07 &&
            Math.abs(u + (i * width) / 2 - side) > 1.27 &&
            input.contextAt(q).density !== 0
          );
        }),
      );
      if (!sound) continue;
      input.signal?.throwIfAborted();
      const built = await input.resolve({
        id,
        classId,
        seed,
        context,
        streetside: "square",
        lod: input.lod,
        reserveLods: true,
        ...(params && { params }),
        ...(input.signal && { signal: input.signal }),
      });
      if (built.issue) {
        if (
          built.issue.code !== "unsupported" ||
          !built.issue.message.startsWith("No provider for ")
        )
          issues.push(built.issue);
        continue;
      }
      const asset = built.asset;
      if (asset.max.x - asset.min.x > width || asset.max.z - asset.min.z > depth) continue;
      const heading = yaw - (asset.frontYaw ?? 0);
      const pose = placement(
        {
          ...asset,
          anchor: {
            x: (asset.min.x + asset.max.x) / 2,
            y: asset.min.y,
            z: (asset.min.z + asset.max.z) / 2,
          },
        },
        p,
        rise + 0.025,
        heading,
      );
      if (!inBounds(input.bounds, p)) {
        if (touches(input.bounds, pose.bounds) && reaches(asset, pose.at, heading, input.bounds))
          dependencies.push(owner(p));
        continue;
      }
      instances.push({
        id,
        source: frame.sourceId,
        classId,
        providerId: asset.providerId,
        at: pose.at,
        yaw: heading,
        meshes: asset.meshes,
        params: asset.params,
        context,
      });
    }
  }
  return { instances, issues, dependencies };
}
