import type { Instance, PageInput, Values, XZ } from "../contracts";
import { dice } from "../core/geometry";
import { masonryAccess } from "../resolver/masonry";
import { timberAccess } from "../resolver/timber";
import { corners, offset } from "./metric";

const light = "wall-oil-lantern";
const provider = "indoor-props.period-light";
export const PERIOD_FRONTAGES = 7;
export const PERIOD_GATES = 2;

/** Before culling, only addressed street lots and the linked gates compete.
 * Do not let an arriving crop change the winners or introduce a free lamp. */
export function periodPriority(
  id: string,
  kind: string,
  context: PageInput["map"]["context"],
  seed: number,
): number {
  const detail = context?.urbanDetail ?? 1;
  if (context?.era !== "medieval" || detail <= 0) return Infinity;
  const gate = kind === "town-gatehouse";
  const civic = kind === "coaching-inn" || kind === "masonry-loggia";
  if (!gate && !civic && kind !== "merchant-house" && kind !== "masonry-house") return Infinity;
  const n = dice(seed, id + ":oil-priority");
  const allowance = gate ? 1 : civic ? 0.94 : 0.35;
  return n > allowance * detail ? Infinity : (gate || civic ? 0 : 1) + n;
}

export type Permit = Readonly<{ id: string; score: number }>;
export function periodPermits(candidates: readonly Permit[], cap: number) {
  return new Set(
    candidates
      .filter(({ score }) => Number.isFinite(score))
      .sort((a, b) => a.score - b.score || (a.id < b.id ? -1 : Number(a.id > b.id)))
      .slice(0, cap)
      .map(({ id }) => id),
  );
}

function field(p: Values, k: string): number {
  const value = p[k];
  return typeof value === "number" ? value : NaN;
}

type Station = Readonly<{
  x: number;
  wall: number;
  side: 1 | -1;
  grade: number;
}>;
/** Coordinates of actual doorway/arcade, not a visual box around a building.
 * Candidate strips are clear of both the threshold axis and property edges;
 * a later triangle check verifies the actual obstruction and bearing. */
function* stations(host: Instance): Generator<Station> {
  const p = host.params;
  if (!p) return;
  if (host.providerId === "buildings.fortification" && host.classId === "town-gatehouse") {
    const hole = field(p, "passWidth") / 2;
    const span = field(p, "span") / 2;
    const wall = field(p, "length") / 2;
    // Prefer the approach face. Round flanking drums may occupy it, so
    // test its other jamb and the actual town-side face too.
    for (const side of [-1, 1] as const)
      for (const s of [-1, 1]) {
        for (const dx of [0.54, 0.89, 1.24]) {
          if (hole + dx > span - 0.24) continue;
          yield {
            x: s * (hole + dx),
            wall: side * wall,
            side,
            grade: side > 0 ? field(p, "rise") : 0,
          };
        }
      }
    return;
  }
  if (host.providerId === "buildings.merchant") {
    const a = timberAccess(p);
    if (!a || host.classId === "market-stall") return;
    const center = field(p, "houseX"),
      width = field(p, "houseWidth");
    for (const s of [-1, 1])
      for (const dx of [1.45, 1.18, 1.81, 2.18]) {
        const x = a.door.x + s * dx;
        if (Math.abs(x - center) > width * 0.5 - 0.18) continue;
        yield { x, wall: a.door.z, side: 1, grade: 0 };
      }
    return;
  }
  if (host.providerId !== "buildings.masonry-town") return;
  const a = masonryAccess(p);
  if (!a?.entrance) return;
  const entrance = a.entrance;
  if (host.classId === "masonry-loggia") {
    for (const b of a.blocks) {
      if (
        Math.abs(b.z + b.depth / 2 - entrance.z) > 0.001 ||
        Math.abs(entrance.x - b.x) > a.routeWidth * 0.5 + 0.47 ||
        Math.abs(entrance.x - b.x) < a.routeWidth * 0.5 + 0.13
      )
        continue;
      yield { x: b.x, wall: entrance.z, side: 1, grade: 0 };
    }
    return;
  }
  const center = field(p, "bodyX"),
    width = field(p, "bodyWidth");
  for (const s of [-1, 1])
    for (const dx of [1.65, 1.44, 1.9, 2.17]) {
      const x = entrance.x + s * dx;
      if (Math.abs(x - center) > width * 0.5 - 0.22) continue;
      yield { x, wall: entrance.z, side: 1, grade: 0 };
    }
}

type XYZTuple = readonly [number, number, number];
type Face = readonly [XYZTuple, XYZTuple, XYZTuple];
function localFaces(host: Instance, site: Station, minY: number, maxY: number) {
  const buffer: Face[] = [];
  const front = site.wall * site.side;
  for (const { positions, indices } of host.meshes) {
    for (let i = 0; i + 2 < indices.length; i += 3) {
      const a = Number(indices[i]) * 3,
        b = Number(indices[i + 1]) * 3,
        c = Number(indices[i + 2]) * 3;
      const ax = Number(positions[a]),
        bx = Number(positions[b]),
        cx = Number(positions[c]);
      if (Math.max(ax, bx, cx) < site.x - 0.14 || Math.min(ax, bx, cx) > site.x + 0.14) continue;
      const ay = Number(positions[a + 1]),
        by = Number(positions[b + 1]),
        cy = Number(positions[c + 1]);
      if (Math.max(ay, by, cy) < minY || Math.min(ay, by, cy) > maxY) continue;
      const az = Number(positions[a + 2]) * site.side,
        bz = Number(positions[b + 2]) * site.side;
      const cz = Number(positions[c + 2]) * site.side;
      if (Math.max(az, bz, cz) < front - 0.02 || Math.min(az, bz, cz) > front + 0.55) continue;
      buffer.push([
        [ax, ay, az],
        [bx, by, bz],
        [cx, cy, cz],
      ]);
    }
  }
  return buffer;
}

function depth(faces: readonly Face[], x: number, y: number) {
  let first = -Infinity;
  for (const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] of faces) {
    const dx = bx - ax,
      ex = cx - ax,
      dy = by - ay,
      ey = cy - ay;
    const det = dx * ey - ex * dy;
    if (Math.abs(det) < 1e-8) continue;
    const t = ((x - ax) * ey - (y - ay) * ex) / det;
    const u = (dx * (y - ay) - dy * (x - ax)) / det;
    if (t >= -1e-6 && u >= -1e-6 && t + u <= 1 + 1e-6)
      first = Math.max(first, az + t * (bz - az) + u * (cz - az));
  }
  return first;
}

const plate = { width: 110, height: 205 } as const;

/** Plate must sit flat at its full exposed back, not merely touch a window
 * corner. The outward shell must not intersect a cap, shop sign or timber.
 * The bounded band is deliberately conservative around detailed trim. */
function bearing(host: Instance, site: Station, heightMM: number) {
  if (!Number.isFinite(site.grade + site.x + site.wall)) return;
  const y = site.grade + heightMM / 1000;
  // Native generated cage width <= 214 mm, and casing/hanger stays inside
  // this .56 m vertical strip, measured from its steel backing plate.
  const faces = localFaces(host, site, y - 0.145, y + 0.415);
  const front = site.wall * site.side;
  const seated = depth(faces, site.x, y);
  if (Math.abs(seated - front) > 0.075) return;
  for (const x of [-1, 0, 1])
    for (const v of [-1, 0, 1])
      if (
        Math.abs(
          depth(faces, site.x + (x * plate.width) / 2000, y + (v * plate.height) / 2000) - seated,
        ) > 0.00065
      )
        return;
  if (faces.some((triangle) => triangle.some((point) => point[2] > seated + 0.0012))) return;
  return seated * site.side;
}

function clear(input: PageInput, at: XZ, yaw: number) {
  for (const corner of corners(offset(at, yaw, 0, 0.185), yaw, 0.3, 0.37)) {
    const c = input.contextAt(corner);
    if (c.era !== "medieval" || c.urbanDetail === 0) return false;
  }
  // An explicit light is authoritative, even if authored dark/zero.
  return !input.map.features.some(
    (f) =>
      f.kind === "point" &&
      f.need?.classId === "sheltered-brazier" &&
      Math.hypot(f.at.x - at.x, f.at.z - at.z) < 1.1,
  );
}

/** Same host owns the metal plate, flame descriptor and walls across the
 * signed boundary. No fixture-only owner can light a missing building.
 * Tiny hardware and optical points are omitted from Far and Horizon. */
export async function periodAt(input: PageInput, host: Instance): Promise<Instance | undefined> {
  if (input.lod === 2) return;
  const id = JSON.stringify(["period-light", host.id]);
  const seed = Math.floor(dice(input.map.seed, id) * 0x7fffffff);
  for (const site of stations(host)) {
    const yaw = host.yaw + (site.side < 0 ? Math.PI : 0);
    for (const mountHeight of [2600, 2440, 2720]) {
      const fit = bearing(host, site, mountHeight);
      if (fit === undefined) continue;
      const at = {
        ...offset(host.at, host.yaw, site.x, fit),
        y: host.at.y + site.grade,
      };
      if (!clear(input, at, yaw)) continue;
      input.signal?.throwIfAborted();
      const context = input.contextAt(at);
      const result = await input.resolve({
        id,
        classId: light,
        providerId: provider,
        seed,
        lod: input.lod,
        context,
        params: {
          mountHeight,
          plateWidth: plate.width,
          plateHeight: plate.height,
          lightMode: "auto",
        },
        ...(input.signal && { signal: input.signal }),
      });
      if (!result.asset) return;
      const { meshes, params } = result.asset;
      return {
        id,
        at,
        yaw,
        context,
        meshes,
        params,
        classId: light,
        providerId: provider,
        ...(host.source && { source: host.source }),
      };
    }
  }
  return undefined;
}
