import type { Instance, PageInput, ProjectedMesh, Surface, Values, XZ } from "../../contracts";
import { boundsOf, dice, inBounds } from "../../core";
import { touches } from "../../core/spatial";
import { corners, offset, relative } from "../metric";
import { withoutPosts } from "../private-boundary";
import type { ParishLease } from "./court";
import { slab } from "./joins";

type Range = { x0: number; x1: number; z0: number; z1: number };
type Frame = Readonly<{
  earth: number;
  front: number;
  toe: number;
  bodyHalf: number;
  oldSeatSide: -1 | 1;
  frontFence: readonly [Instance, Instance];
}>;
type Fitted = Readonly<{ pieces: readonly Instance[]; paving: readonly ProjectedMesh[] }>;
type Point = readonly [number, number, number];

const canonical = (v: number) => Math.round(v * 1000) / 1000;
const span = (q: Range) => ({ x: q.x1 - q.x0, z: q.z1 - q.z0 });
const center = (q: Range) => ({ x: (q.x0 + q.x1) / 2, z: (q.z0 + q.z1) / 2 });
const cross = (q: Range, v: Range, clearance = .025) =>
  q.x0 < v.x1 + clearance && q.x1 > v.x0 - clearance &&
  q.z0 < v.z1 + clearance && q.z1 > v.z0 - clearance;
const profile = (a: number, b: number, z0: number, z1: number): Range =>
  ({ x0: Math.min(a, b), x1: Math.max(a, b), z0, z1 });

/** Only projected native triangles are used to reserve stationary furniture.
 * Input instances already carry the actual asset/contact anchor transform. */
function body(lease: ParishLease, i: Instance): Range | undefined {
  const c = lease.church;
  const local = relative(c.at, c.yaw, i.at);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const m of i.meshes) for (let k = 0; k < m.positions.length; k += 3) {
    const p = offset(local, i.yaw - c.yaw, m.positions[k]!, m.positions[k + 2]!);
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
    z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
  }
  return Number.isFinite(x0 + x1 + z0 + z1) ? { x0, x1, z0, z1 } : undefined;
}

function edge(lease: ParishLease, i: Instance, side: -1 | 1) {
  const { pitch, bays, survey } = i.params ?? {};
  if (i.providerId !== "streetscape.fence" || survey !== "[]" ||
      typeof pitch !== "number" || typeof bays !== "number") return;
  const { x, z } = relative(lease.church.at, lease.church.yaw, i.at);
  const proof = body(lease, i), pole = x + side * pitch * bays / 2;
  const limit = proof && (side < 0 ? proof.x0 : proof.x1);
  // A provider cannot turn a nominal declared post station into a far-off
  // fence body. Require its real footing/cap around the known contact.
  return limit !== undefined && Math.abs(limit - pole) < .24 ? [pole, 0, z] as const : undefined;
}

/** A full parish boundary and a courtyard for waiting/meeting, not two
 * more props at the church door. The existing native west gate and old
 * foundation are fixed. An insufficient reserved lease keeps that old
 * parish, with no fragments from the speculative fit. */
export async function completeParish(input: PageInput, surface: Surface, lease: ParishLease, f: Frame,
  installed: readonly Instance[]): Promise<Fitted | undefined> {
  const { church, lot } = lease, c = church.context ?? lot.context;
  if ((c.urbanDetail ?? 1) < .56 || input.signal?.aborted || lot.returns.length) return;
  const west = edge(lease, f.frontFence[0], -1), east = edge(lease, f.frontFence[1], 1);
  if (!west || !east || Math.abs(west[2] - east[2]) > .001 ||
      Math.abs(west[2] - f.front) > .001) return;
  const left = west[0], right = east[0], front = f.front, back = -lot.depth / 2 + .52;
  const at = (x: number, z: number) => offset(church.at, church.yaw, x, z);
  const occupied = installed.filter(i => i.classId !== "fence").flatMap(i => {
    const b = body(lease, i);
    return b ? [b] : [];
  });
  const quarters = (b: Range) => {
    const p = center(b), w = span(b);
    return corners(at(p.x, p.z), church.yaw, w.x, w.z);
  };
  const safe = (b: Range) => {
    const ring = quarters(b);
    const bound = boundsOf(ring);
    const support = surface.bearing?.(ring);
    return b.x0 > -lot.width / 2 + .18 && b.x1 < lot.width / 2 - .18 &&
      b.z0 > -lot.depth / 2 + .18 && b.z1 < lot.depth / 2 - .18 &&
      !!support && Math.max(Math.abs(support.min - f.earth), Math.abs(support.max - f.earth)) < .024 &&
      !input.protectedLand?.(ring) &&
      !input.reservations.some(r => r.id.startsWith("pin:") && touches(r.bounds, bound)) &&
      ring.every(p => inBounds(input.bounds, p) && input.contextAt(p).region === "russia" &&
        input.contextAt(p).landUse !== "industrial" && surface.waterAt(p) === undefined && surface.wetDistance(p) > 1.1);
  };
  const tag = church.id + ":parish:grounds:";
  const key = (s: string) => Math.floor(dice(input.map.seed, tag + s) * 0x7fffffff);
  async function build(part: string, classId: string, providerId: string, x: number, z: number, yaw: number,
    y: number, params: Values, claim: Range, omit: readonly number[] = []) {
    const id = tag + part;
    const hit = await input.resolve({ id, classId, providerId, lod: input.lod, context: c,
      streetside: "square", seed: key(part), params, ...(input.signal && { signal: input.signal }) });
    const a = hit.asset;
    if (!a || a.providerId !== providerId || a.anchor?.x || a.anchor?.y || a.anchor?.z ||
        a.frontYaw || a.contact || Math.abs(a.min.y) > .05) return;
    const meshes = omit.length ? a.meshes.map(m => withoutPosts(m, [...omit])).filter(m => !!m) : a.meshes;
    const i: Instance = { id, ...(church.source && { source: church.source }), classId, providerId,
      at: { ...at(x, z), y }, yaw: church.yaw + yaw, params: a.params, context: c, meshes };
    const proof = body(lease, i);
    if (proof && proof.x0 >= claim.x0 - .015 && proof.x1 <= claim.x1 + .015 &&
        proof.z0 >= claim.z0 - .015 && proof.z1 <= claim.z1 + .015) return i;
    return;
  }

  const holders = new Set<string>();
  const port = (p: Point) => Math.round(p[0] * 10000) + "/" + Math.round(p[2] * 10000);
  holders.add(port(west)); holders.add(port(east));
  const rearLeft: Point = [left, 0, back], rearRight: Point = [right, 0, back];
  const reaches = [["west", west, rearLeft], ["rear", rearLeft, rearRight], ["east", rearRight, east]] as const;
  const source = Object.fromEntries(Object.entries(f.frontFence[0].params ?? {}).filter(([k]) => k !== "lod"));
  const stock = { ...source, arch: 0, pointed: .06, capRise: .11, plinth: .16,
    trimRings: false, medallions: 0, pickets: 5, blocks: 3, rails: 2, wear: .17 };
  const plans: Array<{ name: string; course: Point[]; limits: Range; omit: number[] }> = [];
  for (const [side, a, b] of reaches) {
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]), count = Math.ceil(len / 3.42);
    if (!count || len / count < 1.05) return;
    const nodes = Array.from({ length: count + 1 }, (_, j): Point =>
      [a[0] + (b[0] - a[0]) * j / count, 0, a[2] + (b[2] - a[2]) * j / count]);
    for (let j = 0; j < count; j += 5) {
      const course = nodes.slice(j, j + 6), lo = course[0]!, hi = course.at(-1)!;
      const limits = profile(Math.min(lo[0], hi[0]) - .225, Math.max(lo[0], hi[0]) + .225,
        Math.min(lo[2], hi[2]) - .225, Math.max(lo[2], hi[2]) + .225);
      if (!safe(limits)) return;
      const omit = [...(holders.has(port(lo)) ? [0] : []), ...(holders.has(port(hi)) ? [course.length - 1] : [])];
      holders.add(port(lo)); holders.add(port(hi));
      plans.push({ name: "rail:" + side + ":" + j, course, limits, omit });
    }
  }
  const pending = plans.map(({ name, course, limits, omit }) =>
    build(name, "fence", "streetscape.fence", 0, 0, 0, f.earth,
      { ...stock, survey: JSON.stringify(course), bays: course.length - 1 }, limits, omit));
  const fence = (await Promise.all(pending)).filter(i => !!i);
  if (fence.length !== pending.length) return;

  const paving: ProjectedMesh[] = [];
  const floor = (name: string, b: Range) => slab(name, [[b.x0, 0, b.z1], [b.x1, 0, b.z1]],
    [[b.x0, 0, b.z0], [b.x1, 0, b.z0]], f.earth - church.at.y - .012);
  const lead = -f.oldSeatSide;
  // The first landable bank wins, not the first free chair position.
  // A broader bank gets an offset meeting pocket and a third seat;
  // the narrow bank is a simpler succession of two landings.
  for (const side of [lead, -lead] as const) {
    const clear = Math.abs(side < 0 ? left : right) - f.bodyHalf - .40;
    if (clear < 3.06) continue;
    const inner = f.bodyHalf + .43;
    const width = clear > 5.6 ? 1.77 : 1.48;
    const wide = clear > 5.6;
    const z0 = f.toe + .33;
    const z1 = z0 + width;
    if (z1 > front - .30) continue;
    const deep = Math.max(back + .69, f.toe - (wide ? 13.7 : 9.7));
    const arm = profile(side * 1.4, side * (inner + width), z0, z1);
    const spine = profile(side * inner, side * (inner + width), deep, z0);
    if (![arm, spine].every(q => safe(q) && !occupied.some(o => cross(o, q)))) continue;
    const seatDepth = 1.26, seatWidth = 2.84;
    const far = Math.abs(side < 0 ? left : right) - .21;
    const seatAxis = Math.min(far - seatDepth / 2 - .03, inner + width + seatDepth / 2 + .12);
    if (seatAxis - seatDepth / 2 < inner + width - .005) continue;
    const stations = wide ? [f.toe - 1.52, f.toe - 6.02, f.toe - 10.41] : [f.toe - 2.22, f.toe - 6.42];
    const landings = stations.map(z => profile(side * (inner + width), side * (seatAxis + seatDepth / 2),
      z - seatWidth / 2, z + seatWidth / 2));
    if (landings.some(q => !safe(q) || q.z0 < deep || q.z1 >= z0 || occupied.some(o => cross(o, q)))) continue;
    const seats = (await Promise.all(stations.map((z, j) => build("seat:" + j, "bench", "streetscape.waiting-seats",
      canonical(side * seatAxis), z, -side * Math.PI / 2, church.at.y,
      { shell: "wood", places: wide && j === 1 ? 4 : 3, width: .52, depth: .49, armEnds: false, gap: 0, armStep: 0 },
      landings[j]!)))).filter(i => !!i);
    if (seats.length !== stations.length) continue;
    paving.push(floor("parish-flank-branch", arm), floor("parish-flank-spine", spine));
    landings.forEach((b, j) => paving.push(floor("parish-flank-landing-" + j, b)));
    return { pieces: [...fence, ...seats], paving };
  }
  // A clear complete perimeter is independent of whether the narrower
  // bank can fit a group. In that case keep the existing forecourt unchanged.
  return { pieces: fence, paving };
}
