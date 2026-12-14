import { expect, it } from "vitest";
import {
  composePoses,
  rotateVector,
  type AssetConstruction,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { construction } from "@scenurgy/buildings-pack/commercial/construction";
import { decodeCommercial, type Commercial } from "@scenurgy/buildings-pack/commercial/parameters";

// Arithmetic tolerance in metres for joints on coincident contact faces. The
// bridge flashing is a real 3 mm threshold and gets a separate allowance.
const eps = 1e-7;
const lip = 0.003;
const radius = 0.3;
const basis = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
] as const;

/** @param a - Site-space direction. @param b - Site-space vector.
 * @returns Signed scalar projection when a is a unit vector. */
function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** @param a - Axis of the sweep box. @param b - Axis of a physical box.
 * @returns Normal to the pair of candidate contact edges. */
function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/** @param site - Final serialized hierarchy and solid contacts.
 * @returns Assembly poses, resolved colliders and typed parts in a common
 * frame. Resolve through parents so tower offsets and part-relative collider
 * offsets are measured even when no room is centred on the site origin. */
function resolve(site: AssetConstruction) {
  const parts = new Map(site.parts.map((part) => [part.id, part]));
  type Key = AssetConstruction["parts"][number]["id"];
  const poses = new Map<Key, LocalPose>();
  /** @param key - Assembly or stock reference.
   * @returns The full rigid pose relative to the building site. */
  function at(key: Key): LocalPose {
    const known = poses.get(key);
    if (known) return known;
    const part = parts.get(key);
    if (!part) throw Error("Missing part " + key);
    const pose = part.parent ? composePoses(at(part.parent), part.pose) : part.pose;
    poses.set(key, pose);
    return pose;
  }

  /** @param key - A labelled room, stair tread or lobby.
   * @returns The owning wing identity. Two storeys can have very different
   * extents, so proximity to a tower origin is insufficient evidence. */
  function wing(key: Key): Key {
    const part = parts.get(key);
    if (part?.type === "buildings:CommercialWing") return key;
    if (!part?.parent) throw Error("Missing wing ancestry");
    return wing(part.parent);
  }
  const boxes = site.colliders.map((contact) => {
    if (contact.response !== "solid" || contact.shape.kind !== "box")
      throw Error("Unsupported contact");
    const pose = composePoses(at(contact.part), contact.pose);
    const [x, y, z] = pose.position;
    const [w, h, d] = contact.shape.size;
    const axes = [
      rotateVector(basis[0], pose.rotation),
      rotateVector(basis[1], pose.rotation),
      rotateVector(basis[2], pose.rotation),
    ] as const;
    // Only the walkable plates use these axis-aligned bounds. Confirm their
    // basis exactly before using their area as quantitative support evidence.
    const type = parts.get(contact.part)?.type;
    const floor = type === "buildings:FloorSlab" || type === "buildings:LinkDeck";
    if (floor && axes.some((axis, i) => Math.abs((axis[i] ?? 0) - 1) > eps))
      throw Error("Non-horizontal deck");
    return {
      id: contact.id,
      part: contact.part,
      type,
      floor,
      x,
      y,
      z,
      axes,
      w,
      h,
      d,
      x0: x - w / 2,
      x1: x + w / 2,
      z0: z - d / 2,
      z1: z + d / 2,
      top: y + h / 2,
    };
  });
  return { at, parts, boxes, wing };
}

type Box = ReturnType<typeof resolve>["boxes"][number];

/** @param b - An actual oriented collider.
 * @param center - Centre of a swept walker prism in site space.
 * @param half - Its half extents in metres.
 * @returns Whether the interiors overlap. Testing both sets of face normals
 * and all nine edge normals is exact for two boxes. A simple axis-aligned
 * enclosure would falsely close narrow passages beside a rotated tower. */
function overlaps(b: Box, center: Vec3, half: Vec3): boolean {
  const delta: Vec3 = [b.x - center[0], b.y - center[1], b.z - center[2]];
  const [u, v, w] = b.axes;
  /** @param axis - Unnormalised candidate separator.
   * @returns True if the projection gap is positive or within contact slack.
   * Ignore a near-zero cross product from coincident edge directions. */
  function separate(axis: Vec3): boolean {
    const norm = Math.hypot(...axis);
    if (norm < 1e-12) return false;
    const walker =
      half[0] * Math.abs(axis[0]) + half[1] * Math.abs(axis[1]) + half[2] * Math.abs(axis[2]);
    const obstacle =
      b.w * Math.abs(dot(axis, u)) + b.h * Math.abs(dot(axis, v)) + b.d * Math.abs(dot(axis, w));
    return Math.abs(dot(axis, delta)) >= walker + obstacle / 2 - eps * norm;
  }
  return (
    !basis.some(separate) &&
    !b.axes.some(separate) &&
    !basis.some((axis) => b.axes.some((edge) => separate(cross(axis, edge))))
  );
}

/** @param site - Real compiler output or a deliberately damaged copy.
 * @param p - Public width, height and tower inputs.
 * @returns Counts of verified doors, crossings and rooms. The interior-only
 * suite independently checks the entire ascent between the two stair joins. */
function sweep(site: AssetConstruction, p: Commercial) {
  const { at, parts, boxes, wing } = resolve(site);
  const plates = boxes.filter((b) => b.floor);
  const lobbies = site.parts
    .filter((part) => part.type === "buildings:Lobby")
    .map((part) => ({ wing: wing(part.id), point: at(part.id).position }));
  const width = p.doorWidth / 2;

  /** @param x0 - West. @param x1 - East. @param z0 - Rear. @param z1 - Front.
   * @param y - Nominal floor elevation. @param height - Vertical clearance.
   * @param apron - Extra unsupported entrance clearance beyond the attachment.
   * Verify the union of contact rectangles. Simple addition of area would let
   * a double-covered join mask a hole elsewhere in the public approach. */
  function walk(
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    y: number,
    height = 1.8,
    apron = 0,
  ) {
    const center: Vec3 = [(x0 + x1) / 2, y + height / 2, (z0 + z1 + apron) / 2];
    const half: Vec3 = [(x1 - x0) / 2, height / 2, (z1 + apron - z0) / 2];
    for (const b of boxes) {
      if (b.floor && b.top <= y + lip + eps) continue;
      if (overlaps(b, center, half)) throw Error("Blocked public path by " + b.id);
    }
    const supports = plates
      .filter(
        (b) => Math.abs(b.top - y) <= lip + eps && b.z1 > z0 && b.z0 < z1 && b.x1 > x0 && b.x0 < x1,
      )
      .sort((a, b) => a.z0 - b.z0);
    // Active supports can change only at one of their X faces. Check the
    // complete Z union for each intervening strip, even a sub-millimetre one.
    const xs = [x0, x1, ...supports.flatMap((b) => [Math.max(x0, b.x0), Math.min(x1, b.x1)])].sort(
      (a, b) => a - b,
    );
    for (const [i, end] of xs.entries()) {
      const start = xs[i - 1];
      if (start === undefined || end - start <= eps) continue;
      let z = z0;
      for (const b of supports)
        if (b.x0 <= start + eps && b.x1 >= end - eps && b.z0 <= z + eps) z = Math.max(z, b.z1);
      if (z < z1 - eps) throw Error("Unsupported public path");
    }
  }

  for (const port of site.attachments) {
    const [x, y, z] = composePoses(at(port.part), port.pose).position;
    if (!lobbies.some(({ point: [u, h] }) => Math.abs(x - u) < eps && Math.abs(h - y) < eps))
      throw Error("Detached entrance");
    walk(x - width, x + width, 0, z, y, 2.25, 0.12);
  }
  const links = plates.filter((b) => b.type === "buildings:LinkDeck");
  for (const deck of links) {
    const y = Math.round(deck.top / p.storeyHeight) * p.storeyHeight;
    const level = lobbies
      .filter(({ point: [, h] }) => Math.abs(h - y) < eps)
      .map(({ point: [x] }) => x);
    const left = Math.max(...level.filter((x) => x < deck.x0));
    const right = Math.min(...level.filter((x) => x > deck.x1));
    if (!Number.isFinite(left + right)) throw Error("Missing bridge lobby");
    walk(left, right, -width, width, y, 2.25);
  }
  /** @param key - Actual destination within one tower.
   * @param x - Approach station on the cross aisle.
   * @param y - Walking elevation, including arrivals on an upper floor.
   * Connect a room bank or stair lane to the lobby of its own tower. */
  function crossAisle(key: AssetConstruction["parts"][number]["id"], x: number, y: number) {
    const owner = wing(key);
    const lobby = lobbies.find((g) => g.wing === owner && Math.abs(g.point[1] - y) < eps);
    if (!lobby) throw Error("Missing lobby");
    const u = lobby.point[0];
    walk(Math.min(x, u) - radius, Math.max(x, u) + radius, -radius, radius, y);
  }

  // The first step and last step are the only tread tops within one riser
  // of a public slab. The next join in each tower belongs to the upper
  // lobby even though the lower storey owns the flight geometry.
  let joins = 0;
  for (const b of boxes) {
    if (b.type !== "buildings:StairTread") continue;
    const y = Math.round(b.top / p.storeyHeight) * p.storeyHeight;
    if (Math.abs(b.top - y) > 0.19 + eps) continue;
    crossAisle(b.part, b.x, y);
    walk(b.x - radius, b.x + radius, b.z1, radius, y);
    joins++;
  }
  if (joins !== 2 * (lobbies.length - site.attachments.length))
    throw Error("Missing stair approach");
  const rooms = site.parts.filter((part) => part.type === "buildings:Room");
  for (const room of rooms) {
    if (!room.parent || parts.get(room.parent)?.type !== "buildings:Hallway")
      throw Error("Missing aisle");
    const [x, y, z] = at(room.id).position;
    const [aisle] = at(room.parent).position;
    crossAisle(room.id, aisle, y);
    walk(aisle - radius, aisle + radius, Math.min(0, z) - radius, Math.max(0, z) + radius, y);
    walk(
      Math.min(x, aisle) - radius,
      Math.max(x, aisle) + radius,
      z - p.openingWidth / 2,
      z + p.openingWidth / 2,
      y,
      2.1,
    );
  }
  return { entries: site.attachments.length, links: links.length, rooms: rooms.length };
}

it("joins real street thresholds, lateral landings and room approaches across moving wings", () => {
  const p = decodeCommercial({
    towers: 2,
    floors: 4,
    asymmetry: 0.25,
    podiumFloors: 1,
    bridges: 2,
    footprint: "oval",
    width: 30,
    depth: 20,
    twist: 158,
    taper: 0.4,
    driftX: 8,
    driftZ: -5,
    stairSide: "right",
    plan: "mixed",
    roomsPerWing: 2,
    doorWidth: 3.2,
    openingWidth: 1.7,
    atrium: true,
    atriumSize: 1,
  });
  expect(sweep(construction(p, 811), p)).toEqual({ entries: 2, links: 3, rooms: 40 });
});

it("rejects blocked and unsupported crossings despite intact route labels", () => {
  const p = decodeCommercial({
    towers: 2,
    floors: 2,
    bridges: 1,
    plan: "arcade",
    roomsPerWing: 1,
    doorWidth: 1.4,
  });
  const site = construction(p, 37);
  expect(sweep(site, p)).toEqual({ entries: 2, links: 1, rooms: 4 });
  const key = site.parts.find((part) => part.type === "buildings:LinkDeck")?.id;
  const plate = site.colliders.find((c) => c.part === key);
  if (plate?.response !== "solid" || plate.shape.kind !== "box") throw Error("Missing link plate");
  const [x, y, z] = plate.pose.position;
  const raised = { ...plate, pose: { ...plate.pose, position: [x, y + 1, z] as const } };
  const short = {
    ...plate,
    shape: { ...plate.shape, size: [1, plate.shape.size[1], plate.shape.size[2]] as const },
  };
  for (const [changed, reason] of [
    [raised, "Blocked"],
    [short, "Unsupported"],
  ] as const) {
    const colliders = site.colliders.map((c) => (c === plate ? changed : c));
    expect(() => sweep({ ...site, colliders }, p)).toThrow(reason);
  }
});
