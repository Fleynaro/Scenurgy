import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { ResolveRequest, XZ } from "../contracts";
import { assetResult, rejection } from "../resolver/assets";
import { clearWalk } from "./pockets";
import { staffWalkHalf } from "./industrial-staff";

const laneHalf = 2.8;
const mouthHalf = 1.9;

/** @param depth - Full signed plot plus apron in metres. @param apron -
 * Receiving curb distance in metres. @param padDepth - Centered rear deck
 * depth in metres. @returns Straight and flared stations of a two-bank
 * cooperative, in the shared local slab frame rather than the house frame. */
function opposedGarageStations(depth: number, apron: number, padDepth: number) {
  const end = depth / 2, table = end - apron, head = (padDepth - apron) / 2;
  return { end, table, out: table + clearWalk, head, rear: -(padDepth + apron) / 2, flare: head + 2.75 };
}

/** @param depth - Full signed slab run in metres. @param apron - Receiving
 * curb distance in metres. @param padWidth - Width of the admitted two-bank
 * deck, including the actual roof envelopes. @param padDepth - Its full
 * centred run. @param aisle - Swept reversing strip in metres. @returns The
 * precise motor land occupied by both banks, the taper and the signed mouth.
 * Adjacent turf and the two public footway shoulders are not leased. */
export function opposedGarageMotorLease(depth: number, apron: number, padWidth: number,
  padDepth: number, aisle: number): readonly XZ[] {
  const { end, table, out, head, rear, flare } = opposedGarageStations(depth, apron, padDepth);
  const edge = padWidth / 2, gap = aisle / 2;
  // Preserve the recesses beside the connector; a bounding box here would
  // falsely evict a valid garage when a neighbour paints their own side bed.
  const side = [
    { x: edge, z: rear }, { x: edge, z: head }, { x: gap, z: head },
    { x: laneHalf, z: flare }, { x: laneHalf, z: table }, { x: mouthHalf, z: out }, { x: mouthHalf, z: end },
  ];
  return [...side, ...side.slice().reverse().map(({ x, z }) => ({ x: -x, z }))];
}

/** @param r - One surveyed compact row or pair of banks and its road-facing apron.
 * @returns A single sealed branching platform. Never lay second asphalt over
 * a complete hidden rectangle. The rest of the original lease remains soil. */
export function garageApron(r: ResolveRequest) {
  const { layout, width, depth, rise, apron, padWidth, padDepth, aisle, bankFront,
    staffX, staffStart } = r.params ?? {};
  const signalled = staffX !== undefined || staffStart !== undefined;
  const short = layout === "garage-row-apron";
  if (r.context?.region !== "russia" || r.strictEra === "medieval" || r.context.era === "medieval" ||
      typeof width !== "number" || typeof depth !== "number" || typeof apron !== "number" ||
      typeof padWidth !== "number" || typeof padDepth !== "number" || typeof aisle !== "number" ||
      !Number.isFinite(width + depth + apron + padWidth + padDepth + aisle) || rise !== 0.23 ||
      width < (short ? 16 : 25) || width > 60 || depth > 45 || depth - apron < (short ? 20 : 26) ||
      apron < 3.2 || apron > 6 || padWidth > width - 1 ||
      (short ? typeof bankFront !== "number" || !Number.isFinite(bankFront) ||
        bankFront < 7.8 || bankFront > (depth - apron) / 2 - 2.2 ||
        padDepth - bankFront < 2.1 || padDepth - bankFront > (depth - apron) / 2 - 0.1 ||
        padWidth < 9 || aisle !== 6.4 : bankFront !== undefined ||
        padWidth < aisle + 9 || padDepth < 11 || padDepth > depth - apron - 8 || aisle < 7 || aisle > 8.5) ||
      Object.keys(r.params ?? {}).some(key =>
        !(short && key === "bankFront") &&
        !(short && (key === "staffX" || key === "staffStart")) &&
        !["layout", "width", "depth", "rise", "apron", "padWidth", "padDepth", "aisle"].includes(key)))
    return rejection(r, "conflict", "Garage access needs surveyed level banks and a continuous street table");

  type Batch = { p: number[]; i: number[]; n: number[] };
  type Point = readonly [number, number];
  const batch = (): Batch => ({ p: [], i: [], n: [] });
  const walk = batch(), drive = batch(), yard = batch(), staff = batch();
  const rim = new Map<string, readonly [Point, Point]>();
  const top = rise, bottom = -0.03;
  // Station endpoints share exact coordinates across material boundaries.
  // Cancel opposite half-edges first, then close just the exposed perimeter.
  function quad(b: Batch, l: number, h: number, z: number, to: number, a = l, c = h) {
    const face: Point[] = [[l, z], [a, to], [c, to], [h, z]];
    for (const y of [top, bottom]) {
      const i = b.p.length / 3;
      for (const [x, f] of face) {
        b.p.push(x, y, f);
        b.n.push(0, y === top ? 1 : -1, 0);
      }
      if (y === top) b.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
      else b.i.push(i, i + 2, i + 1, i, i + 3, i + 2);
    }
    for (const [j, p] of face.entries()) {
      const q = face[(j + 1) % 4];
      if (q && !rim.delete(JSON.stringify([q, p]))) rim.set(JSON.stringify([p, q]), [p, q]);
    }
  }

  const left = -padWidth / 2, right = -left, gap = aisle / 2;
  const long = opposedGarageStations(depth, apron, padDepth);
  const { end, table, out } = long;
  // Straight rows need more pullout in front than slab behind. Keep the
  // original asymmetric bearing under the row; taper only after 5.5 m.
  const rear = short ? Number(bankFront) - padDepth - apron / 2 : long.rear;
  const head = short ? Number(bankFront) - apron / 2 : long.head;
  const flare = short ? table : long.flare;
  const w = width / 2;
  const door = typeof staffStart === "number" && typeof staffX === "number"
    ? { z: staffStart, l: staffX - staffWalkHalf, h: staffX + staffWalkHalf } : undefined;
  if (signalled && (!short || !door || !Number.isFinite(door.z + door.l + door.h) ||
      door.z < rear + .5 || door.z > head - 2 || table - head < 1 || table - head > 7 ||
      !(door.h < -gap - 1.1 || door.l > gap + 1.1) ||
      door.l < left + .22 || door.h > right - .22))
    return rejection(r, "conflict", "The staff walk must stay inside the supported outer apron flank");

  /** @param l - Existing low flank at the beginning of the slab course.
   * @param h - Existing high flank there. @param z - First axial station.
   * @param to - Final axial station. @param a - Low end taper.
   * @param c - High end taper. @param b - Ordinary material for this course.
   * @param marked - Whether the selected inset is already a walking route.
   * Partition the whole course on the same two exact X lines. This produces
   * opposing half-edges at both joins instead of two stacked surfaces. */
  function flank(l: number, h: number, z: number, to: number, a: number, c: number,
    b: Batch, marked: boolean) {
    if (!door || Math.max(l, a) >= door.l || Math.min(h, c) <= door.h) {
      quad(b, l, h, z, to, a, c);
      return;
    }
    quad(b, l, door.l, z, to, a, door.l);
    quad(marked ? staff : b, door.l, door.h, z, to);
    quad(b, door.h, h, z, to, door.h, c);
  }
  // The unchanged reversing aisle keeps its exact footprint. Where needed
  // its rear course shares the same Z station as the staff threshold.
  if (door) {
    for (const [z, to, marked] of [[rear, door.z, false], [door.z, head, true]] as const) {
      flank(left, -gap, z, to, left, -gap, yard, marked);
      flank(gap, right, z, to, gap, right, yard, marked);
      quad(drive, -gap, gap, z, to);
    }
    // Only the narrow walk occupies the gap between the flared dock
    // forecourt and the existing public approach. Surrounding ground stays.
    quad(staff, door.l, door.h, head, table);
  } else {
    quad(yard, left, -gap, rear, head);
    quad(yard, gap, right, rear, head);
    quad(drive, -gap, gap, rear, head);
  }
  quad(drive, -gap, gap, head, flare, -laneHalf, laneHalf);
  if (!short) quad(drive, -laneHalf, laneHalf, flare, table);
  // The common pavement never changes elevation or takes a second cut.
  flank(-w, -laneHalf, table, out, -w, -mouthHalf, walk, true);
  quad(walk, -laneHalf, laneHalf, table, out, -mouthHalf, mouthHalf);
  flank(laneHalf, w, table, out, mouthHalf, w, walk, true);
  flank(-w, -mouthHalf, out, end, -w, -mouthHalf, walk, true);
  quad(drive, -mouthHalf, mouthHalf, out, end);
  flank(mouthHalf, w, out, end, mouthHalf, w, walk, true);
  for (const [[ax, az], [bx, bz]] of rim.values()) {
    const i = walk.p.length / 3, dx = bx - ax, dz = bz - az, span = Math.hypot(dx, dz);
    walk.p.push(ax, top, az, ax, bottom, az, bx, bottom, bz, bx, top, bz);
    walk.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
    for (let j = 0; j < 4; j++) walk.n.push(-dz / span, 0, dx / span);
  }
  const meshes: GalleryMesh[] = [];
  function finish(b: Batch, name: string, color: readonly [number, number, number], member = name) {
    const part = parseLocalId(member, "/paving");
    meshes.push({
      part, material: name, stock: b === walk || b === staff ? "paving" : "asphalt",
      color, metallic: 0, roughness: 0.9,
      positions: new Float32Array(b.p), normals: new Float32Array(b.n), indices: new Uint32Array(b.i),
      surfaces: [{ part, slot: part, firstIndex: 0, indexCount: b.i.length }],
    });
  }
  const t = 0.51 + (r.context.snow ?? 0) * 0.18 - (r.context.wetness ?? 0) * 0.13;
  finish(drive, "service-lane", [t, t - 0.01, t - 0.03]);
  finish(yard, "service-bay", [t + 0.05, t + 0.03, t + 0.01]);
  finish(walk, "service-table", [0.63, 0.62, 0.59]);
  if (door) finish(staff, "service-table", [0.665, 0.645, 0.606], "staff-walk");
  return assetResult(r, "base.public-paving", {
    layout: short ? "garage-row-apron" : "garage-court", width, depth, rise, apron, padWidth, padDepth, aisle,
    ...(short && { bankFront }),
    // Registry admission compares hard parameters exactly; do not recover
    // the signed X by averaging Float64 half-widths again.
    ...(door && typeof staffX === "number" && typeof staffStart === "number" && { staffX, staffStart }),
  }, meshes, 0, { x: 0, y: 0, z: 0 });
}
