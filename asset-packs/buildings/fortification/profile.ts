import type { Vec3 } from "@scenurgy/contracts";

/** Native-scale blocks. +Y is elevation; a wall or stair goes along +Z.
 * The +X face of a wall belongs to the town interior. The gate has the
 * same axes, so the wall connects at its +/-X cheeks, not its street ends. */
export interface EnclosureSpec {
  kind: "wall" | "gatehouse" | "tower" | "stair";
  /** Footway neck width shared by every wall attachment, in metres. */
  width?: number;
  /** Wall/stair length or between gate portals. */
  length?: number;
  /** Gate width along wall, including its attached towers. */
  span?: number;
  /** Wall-walk elevation at end A, or above a gate threshold. */
  height?: number;
  /** Difference between native footway elevations at A and B. */
  rise?: number;
  /** For a wall only, separate endpoint terrain elevation. */
  groundRise?: number;
  /** Embed the thin visible plinth well below the surveyed terrain. */
  foundation?: number;
  /** Two wall faces can mate on angled cut planes without an extra post. */
  miterA?: number;
  miterB?: number;
  outer?: boolean;
  parapet?: number;
  crenel?: number;
  bay?: number;
  /** Native doorway: full clear width and centre-of-arch clearance. */
  passWidth?: number;
  passHeight?: number;
  /** Optional width of an existing, centred transport surface in the vault.
   * Without it, this is a standalone gate with a complete stone threshold. */
  throughWidth?: number;
  /** 0 is round spring, 1 is elongated arch, -1 is flattened. */
  crown?: number;
  radius?: number;
  round?: boolean;
  corner?: number;
  capHeight?: number;
  roofRise?: number;
  seed?: number;
  weathering?: number;
  stone?: number;
  trim?: number;
  roof?: number;
}
export interface EnclosureSocket {
  id: string;
  kind: "wall-walk" | "gate-street" | "stair-foot";
  center: Vec3;
  outward: Vec3;
  width: number;
  clearHeight?: number;
}
export type LocalBounds = Readonly<{ min: Vec3; max: Vec3 }>;
/** Bounds are conservative site claims, not collision; never fill a gate with this box. */
export interface EnclosureAccess {
  bounds: LocalBounds;
  ports: EnclosureSocket[];
}
export type EnclosureProfile = Readonly<
  Required<Omit<EnclosureSpec, "throughWidth">> & Pick<EnclosureSpec, "throughWidth">
>;
const deg = Math.PI / 180;

/** @param spec - Local metre recipe. @returns Fully admitted envelope.
 * Reject a bad fit instead of hiding a berm or shrinking an opening. */
export function fortificationProfile(spec: EnclosureSpec): EnclosureProfile {
  const { kind } = spec;
  if (!["wall", "gatehouse", "tower", "stair"].includes(kind))
    throw RangeError("Unknown enclosure piece");
  const { outer = false, round = true } = spec;
  const n = (key: keyof EnclosureSpec, low: number, high: number, fallback: number) => {
    const raw = spec[key] ?? fallback;
    if (typeof raw !== "number" || !Number.isFinite(raw) || raw < low || raw > high)
      throw RangeError("Invalid enclosure dimension: " + key);
    return raw;
  };
  const width = n("width", 2.45, 6, 3.3);
  const length = n(
    "length",
    kind === "gatehouse" ? 6 : kind === "stair" ? 2 : 5,
    kind === "gatehouse" ? 15 : kind === "stair" ? 40 : 80,
    kind === "gatehouse" ? 8 : kind === "stair" ? 9 : 22,
  );
  const span = n("span", 10, 24, 16);
  const height = n("height", kind === "gatehouse" ? 5.8 : 3.3, 15, outer ? 6.2 : 9.1);
  const rise = n("rise", kind === "stair" ? 0.18 : -15, 15, kind === "stair" ? 3 : 0);
  const groundRise = n("groundRise", -16, 16, kind === "wall" ? rise : 0);
  const foundation = n("foundation", 0.4, 4, 1.5);
  const miterA = n("miterA", -31, 31, 0),
    miterB = n("miterB", -31, 31, 0);
  const parapet = n("parapet", 0.65, 1.55, outer ? 0.84 : 1.04);
  const crenel = n("crenel", 0.12, 1.2, outer ? 0.4 : 0.72);
  const bay = n("bay", 1.15, 4, outer ? 2.6 : 2.05);
  const passWidth = n("passWidth", 2.5, 7, 4.1);
  // A transport lease must leave two actual courses alongside the street,
  // never the entire floor removed or a hairline prism at the reveal.
  const throughWidth = n("throughWidth", 0, passWidth - 0.1, 0);
  if (spec.throughWidth !== undefined && (kind !== "gatehouse" || throughWidth < 2))
    throw RangeError("A through-road needs a gatehouse and two masonry margins");
  const passHeight = n("passHeight", 2.65, 6.4, 4.6);
  const crown = n("crown", -1, 1, 0);
  const radius = n("radius", 3, 8, 4.5);
  const corner = n("corner", 65, 180, 180);
  const capHeight = n("capHeight", 1.2, 6, outer ? 2.35 : 3.1);
  const roofRise = n("roofRise", 0, 10, outer ? 0 : 4.35);
  const arcRise = (0.38 + crown * 0.14) * passWidth;
  if (
    kind === "wall" &&
    (Math.abs(rise) > length * 0.125 ||
      Math.abs(groundRise) > length * 0.25 ||
      height + rise - groundRise < 2.7 ||
      length - width * 0.5 * (Math.abs(Math.tan(miterA * deg)) + Math.abs(Math.tan(miterB * deg))) <
        4)
  )
    throw RangeError("Wall endpoints need an intermediate stair or terrace");
  if (
    kind === "gatehouse" &&
    (passHeight - arcRise < 2.12 ||
      height < passHeight + Math.max(0, rise) + 0.56 ||
      Math.abs(rise) > length * 0.08 ||
      span - passWidth < 4.4 ||
      width > length - 0.5)
  )
    throw RangeError("Gate crown, jamb or approach has no physical room");
  if (
    kind === "stair" &&
    (length / Math.ceil(rise / 0.186) < 0.254 || length / Math.ceil(rise / 0.186) > 0.99)
  )
    throw RangeError("No walkable stair pitch at this length");
  const innerRadius = radius * (round ? 1 : Math.SQRT1_2);
  // The two full-width approach collars must separate before reaching
  // their outer planes. An acute elbow on a tiny square drum is not safe.
  if (
    kind === "tower" &&
    (rise ||
      groundRise ||
      radius < width * 0.62 + 0.3 ||
      (width / 2 + 0.03) / Math.sin((corner * deg) / 2) > innerRadius)
  )
    throw RangeError("Tower walk is level and needs a full corner bay");
  if (kind === "stair" && (rise / length > 0.69 || rise / length < 0.055))
    throw RangeError("Stair pitch is outside walkable stock");
  if (typeof outer !== "boolean" || typeof round !== "boolean")
    throw RangeError("Invalid enclosure flags");
  const seed = n("seed", 0, 4294967295, 0),
    weathering = n("weathering", 0, 1, 0.52);
  const stone = n("stone", 0, 0xffffff, outer ? 0xb0a895 : 0xaaa08c);
  const trim = n("trim", 0, 0xffffff, outer ? 0xc4bca8 : 0xc9b9a0);
  const roof = n("roof", 0, 0xffffff, outer ? 0x66574a : 0x514a49);
  if (![seed, stone, trim, roof].every(Number.isInteger))
    throw RangeError("Expected packed sRGB or unsigned seed");
  return {
    kind,
    width,
    length,
    span,
    height,
    rise,
    groundRise,
    foundation,
    miterA,
    miterB,
    outer,
    parapet,
    crenel,
    bay,
    passWidth,
    passHeight,
    ...(throughWidth > 0 && { throughWidth }),
    crown,
    radius,
    round,
    corner,
    capHeight,
    roofRise,
    seed,
    weathering,
    stone,
    trim,
    roof,
  };
}
/** Shared cross-section, leaving the same free walking width wherever it meets. */
export const walkWidth = (p: EnclosureProfile) => p.width - 0.76;
export const bend = (a: number) => a * deg;
/** @param p - Gatehouse admission. @returns Arch rise and spring height above local road. */
export function arch(p: EnclosureProfile) {
  const rise = (0.38 + p.crown * 0.14) * p.passWidth;
  return { rise, spring: p.passHeight - rise };
}
/** @param p - Tower recipe. @returns Common outward socket yaw and radius.
 * The wide platform bridges the polygon beneath, so a curve needs no
 * detached rectilinear wall tips. */
export function towerSockets(p: EnclosureProfile) {
  return [0, bend(p.corner)].map((yaw) => ({ yaw, reach: p.radius + 1.2 }));
}
export const gateDrumRadius = (p: EnclosureProfile) =>
  Math.min((p.span - p.passWidth) * 0.235, 2.75, p.length * 0.24);
export function access(p: EnclosureProfile): EnclosureAccess {
  const { kind, width, length, height, rise, radius, span, capHeight, roofRise, foundation } = p;
  const newPort = (
    id: string,
    kind: EnclosureSocket["kind"],
    center: Vec3,
    outward: Vec3,
    w: number,
    clearHeight?: number,
  ): EnclosureSocket => ({
    id,
    kind,
    center,
    outward,
    width: w,
    ...(clearHeight !== undefined && { clearHeight }),
  });
  const wall = walkWidth(p);
  const half = length / 2;
  if (kind === "gatehouse") {
    const w = span / 2,
      d = length / 2,
      extension = Math.max(0.55, width / 2 + 2.065 * gateDrumRadius(p) + 0.05 - d);
    // The gatehouse has two open streetside portals. Its parapet walk is
    // structurally above the aperture and perpendicular to the ground path.
    return {
      bounds: {
        min: [-w, -foundation + Math.min(0, rise), -d - extension],
        max: [
          w,
          height + capHeight + Math.max(0.05 + roofRise, 0.04 + p.parapet * 0.78 + p.crenel),
          d + 0.55,
        ],
      },
      ports: [
        newPort("street.outer", "gate-street", [0, 0, -d], [0, 0, -1], p.passWidth, arch(p).spring),
        newPort(
          "street.inner",
          "gate-street",
          [0, rise, d],
          [0, 0, 1],
          p.passWidth,
          arch(p).spring,
        ),
        newPort("walk.west", "wall-walk", [-w, height, 0], [-1, 0, 0], wall),
        newPort("walk.east", "wall-walk", [w, height, 0], [1, 0, 0], wall),
      ],
    };
  }
  if (
    kind === "stair" &&
    (length / Math.ceil(rise / 0.186) < 0.254 || length / Math.ceil(rise / 0.186) > 0.99)
  )
    throw RangeError("No walkable stair pitch at this length");
  if (kind === "tower") {
    const reach = radius + 1.2 + width * 0.5;
    return {
      bounds: {
        min: [-reach, -foundation, -reach],
        max: [reach, height + capHeight + roofRise + 2, reach],
      },
      ports: towerSockets(p).map(({ yaw, reach }, i) =>
        newPort(
          i ? "walk.b" : "walk.a",
          "wall-walk",
          [Math.sin(yaw) * reach, height, Math.cos(yaw) * reach],
          [Math.sin(yaw), 0, Math.cos(yaw)],
          wall,
        ),
      ),
    };
  }
  const isWall = kind === "wall";
  const a = bend(isWall ? p.miterA : 0),
    b = bend(isWall ? p.miterB : 0);
  const over = (width / 2) * Math.max(Math.abs(Math.tan(a)), Math.abs(Math.tan(b)));
  return {
    bounds: {
      min: [
        -width / 2 - (isWall ? (p.outer ? 0.04 : 0.13) : 0),
        Math.min(0, p.groundRise) - foundation,
        -half - over - (isWall ? 0.09 : 0),
      ],
      max: [
        width / 2 + (isWall ? 0.04 : 0),
        (isWall ? height + Math.max(0, rise) + p.crenel : rise + 0.08) + p.parapet,
        half + over + (isWall ? 0.09 : 0),
      ],
    },
    ports: [
      newPort(
        isWall ? "walk.a" : "street.foot",
        isWall ? "wall-walk" : "stair-foot",
        [0, isWall ? height : 0, -half],
        [Math.sin(a), 0, -Math.cos(a)],
        wall / Math.cos(a),
      ),
      newPort(
        "walk.b",
        "wall-walk",
        [0, isWall ? height + rise : rise, half],
        [-Math.sin(b), 0, Math.cos(b)],
        wall / Math.cos(b),
      ),
    ],
  };
}
/** Profile + exact local sockets and conservative site claim, before allocation. */
export function fortificationAccess(spec: EnclosureSpec) {
  return access(fortificationProfile(spec));
}
