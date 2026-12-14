import type {
  AssetConstruction,
  AssetPart,
  AttachmentPort,
  GalleryMesh,
  LocalPose,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { passageAttachment, type Socket } from "@scenurgy/levels-pack";
import { Facets } from "../../../shared/facets";
import {
  terminalKey,
  terminalFinishes,
  type TerminalPaint,
  type TerminalRole,
} from "./terminal-identity";

/** All metres. +X in the mouth frame points out of the room, +Y is up and
 * +Z is the tangent in the direction of increasing bearing. A positive depth
 * is *outside* the room. Neither reveal nor ornament obstructs the room. */
type Rect = readonly [left: number, bottom: number, right: number, top: number];
type Lod = 0 | 1 | 2;
const thickness = 0.16;
const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
/** @param name - Authored occurrence key. @returns A validated asset-local ID. */
const key = (name: string) => parseLocalId(name, "/theed-palace/terminal");
/** @param b - Outer rectangle. @param margin - Border width.
 * @returns A parallel inner rectangle in the same tangent/up coordinates. */
const inset = ([l, b, r, t]: Rect, margin: number): Rect => [
  l + margin,
  b + margin,
  r - margin,
  t - margin,
];

/** @param s - Finished square Levels room mouth, not a centreline sample.
 * @returns The single frame used for both packed visual and collision geometry.
 * Levels stores the XZ bearing; the public port creation handles the quaternion sign. */
function frame(s: Socket) {
  const c = Math.cos(s.yaw),
    d = Math.sin(s.yaw);
  const point = (u: number, y: number, depth = 0): Vec3 => [
    s.at[0] + c * depth - d * u,
    s.at[1] + y,
    s.at[2] + d * depth + c * u,
  ];
  const normal = (out: number, up = 0, across = 0): Vec3 => [
    out * c - across * d,
    up,
    out * d + across * c,
  ];
  return { point, normal };
}
type Frame = ReturnType<typeof frame>;

/** @param rgb - sRGB8 channel assignment. @param gain - Chasing darkens the same alloy.
 * @param light - Fraction of warm white mixed into the polished highlights.
 * @returns PBR base colour without a painted lighting direction. */
function tint(rgb: number, gain = 1, light = 0): Vec3 {
  const channel = (shift: number, white: number) =>
    (((rgb >>> shift) & 255) * gain * (1 - light) + white * light) / 255;
  return [channel(16, 255), channel(8, 218), channel(0, 137)];
}
/** @param bronze - Director's base metal. @param stone - Jamb stone.
 * @returns Six bounded material draws irrespective of the number of panels. */
function palette(bronze: number, stone: number) {
  return {
    stone: { color: tint(stone), metallic: 0, roughness: 0.77 },
    bronze: { color: tint(bronze, 0.6), metallic: 0.46, roughness: 0.39, clearFinish: 0.47 },
    chased: { color: tint(bronze, 0.22), metallic: 0.38, roughness: 0.46 },
    gilt: { color: tint(bronze, 0.92, 0.1), metallic: 0.59, roughness: 0.28, clearFinish: 0.7 },
    accent: {
      color: [0.86, 0.135, 0.075] as Vec3,
      metallic: 0.12,
      roughness: 0.28,
      emission: 0.45,
    },
    seal: { color: [0.095, 0.077, 0.065] as Vec3, metallic: 0, roughness: 0.85 },
  };
}

/** A separate closed contact prism. A single unbroken front avoids a collision
 * split at the visual meeting joint. Face order is CCW from outside. The edge
 * list is also used to close the optical sides, so the footprint cannot drift.
 * @param p - Socket transform. @param half - Half-width. @param h - Clear height.
 * @returns Six quads in the enclosing room frame: room, outside, bottom, top, jambs. */
function prism({ point }: Frame, half: number, h: number) {
  const a = point(-half, 0),
    b = point(half, 0),
    c = point(half, h),
    d = point(-half, h);
  const A = point(-half, 0, thickness),
    B = point(half, 0, thickness),
    C = point(half, h, thickness),
    D = point(-half, h, thickness);
  return [
    [a, b, c, d],
    [A, D, C, B],
    [a, A, B, b],
    [d, c, C, D],
    [a, d, D, A],
    [b, B, C, c],
  ] as const;
}
type Prism = ReturnType<typeof prism>;
/** @param faces - Ordered solid faces. @returns The resident triangle soup and
 * digest of the *actual bytes*, invariant to lacquer, drawing LOD and semantic labels. */
async function solid(faces: Prism) {
  const contact = new Float32Array(6 * 2 * 9);
  let cursor = 0;
  for (const [a, b, c, d] of faces)
    for (const point of [a, b, c, a, c, d]) {
      contact.set(point, cursor);
      cursor += 3;
    }
  const hash = await crypto.subtle.digest("SHA-256", contact);
  const digest = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
  return { contact, digest };
}

/** Address every trim group where it is drawn. Facets deduplicates part/paint
 * ranges and allocates only resident materials, not one draw per molding. */
class Leaves extends Facets<Frame, TerminalPaint> {
  /** @param name - Full occurrence-local owner. */
  public select(name: string) {
    this.owner = name;
  }
  /** @param rect - Tangent/up boundary. @param depth - Outward displacement.
   * @returns Four corners starting at the lower left, CCW from inside the room. */
  private cycle([l, b, r, t]: Rect, depth: number) {
    const { point } = this.params;
    return [
      point(l, b, depth),
      point(r, b, depth),
      point(r, t, depth),
      point(l, t, depth),
    ] as const;
  }
  /** @param bounds - Complete front patch. @param paint - Coating channel. */
  public field(bounds: Rect, paint: TerminalPaint) {
    this.face(paint, this.params.normal(-1), ...this.cycle(bounds, 0));
  }
  /** @param rect - Outer bounds. @param inner - Nested inner bounds.
   * @param paint - Coating. @param from - Outer depth. @param to - Inner depth.
   * Four disjoint mitered faces join corresponding corners, without stacking
   * coplanar rectangles. Recesses are cut into the slab, never into the room. */
  public ring(rect: Rect, inner: Rect, paint: TerminalPaint, from = 0, to = 0) {
    const [a, b, c, d] = this.cycle(rect, from),
      [e, f, g, h] = this.cycle(inner, to),
      n = this.params.normal(-1);
    this.face(paint, n, a, b, f, e);
    this.face(paint, n, b, c, g, f);
    this.face(paint, n, c, d, h, g);
    this.face(paint, n, d, a, e, h);
  }

  /** @param rect - Top panel on one leaf. @param left - Mirror through the joint.
   * The shallow elliptical inlet is ornamental. It does NOT change the port
   * profile. A run of vertical sections divides each leaf into blackened bronze,
   * a bright inner lip and a burnished surround. Fill every interval right up
   * to its neighbour instead of hiding holes behind an overlapping arch mesh. */
  public arch([l, b, r, t]: Rect, left: boolean) {
    const { point, normal } = this.params,
      n = normal(-1);
    const steps = this.level === 0 ? 16 : this.level === 1 ? 7 : 3;
    // The profile grows from the outside jamb up to the centre. Angular
    // spacing puts extra samples at the fast turn near each spring point.
    const w = r - l,
      h = t - b,
      rise = Math.min(w * 0.95, h * 0.63);
    const band = Math.min(w * 0.095, h * 0.105);
    const section = (i: number) => {
      const angle = (i * Math.PI) / (2 * steps);
      const x = left ? r - w * Math.cos(angle) : l + w * Math.cos(angle);
      const edge = t - band * 1.6 - rise * (1 - Math.sin(angle));
      return [point(x, b), point(x, edge), point(x, edge + band * 0.19), point(x, t)] as const;
    };
    let a = section(0);
    for (let i = 1; i <= steps; i++) {
      const q = section(i);
      this.face("chased", n, a[0], q[0], q[1], a[1]);
      this.face("gilt", n, a[1], q[1], q[2], a[2]);
      this.face("bronze", n, a[2], q[2], q[3], a[3]);
      a = q;
    }
  }
  /** @param l - Left edge. @param r - Right edge. @param h - Lintel elevation.
   * A very narrow red line on either side of the dark gasket. The interrupted
   * enamel never breaks through the backing metal, even at maximum detail. */
  public stripe(l: number, r: number, h: number) {
    const bands =
      this.level === 0 ? [0.034, 0.246, 0.253, 0.617, 0.624, 0.965, 1] : [0.034, 0.965, 1];
    let last = 0;
    for (const [i, stop] of bands.entries()) {
      this.field([l, last, r, h * stop], i % 2 === 0 ? "bronze" : "accent");
      last = h * stop;
    }
  }
}

/** @param socket - A real, unused room socket with outward bearing and floor origin.
 * @param id - Local root key, unique within the parent assembly.
 * @param lod - 0 chased, 1 simplified, 2 distant; contact never changes.
 * @param bronze - Packed sRGB8 leaf finish. @param stone - Packed sRGB8 surround.
 * @returns Static opaque closure, structural contact and its mated Levels interface.
 * Never count a closed terminal as a traversable passage. To continue the route,
 * remove the terminal and consume the room's original socket with a real sweep. */
export async function closeMouth(
  socket: Socket,
  id: string,
  lod: Lod,
  bronze: number,
  stone: number,
): Promise<{
  meshes: GalleryMesh[];
  contact: Float32Array<ArrayBuffer>;
  construction: AssetConstruction;
  port: AttachmentPort;
}> {
  const { width, height, at, yaw, profile } = socket;
  // Official passage bounds, not the narrower defaults of one palace preset.
  // Nonrectangular mouths must end in a genuine adapter before using this closure.
  if (profile !== "square")
    throw new RangeError("Square terminal requires a square Levels mouth or an adapter");
  if (
    !(width >= 2 && width <= 9 && height >= 2.3 && height <= 7) ||
    ![width, height, yaw, ...at].every(Number.isFinite) ||
    !at.every((v) => Math.abs(v) <= 8192) ||
    ![0, 1, 2].includes(lod) ||
    ![bronze, stone].every((v) => Number.isInteger(v) && v >= 0 && v <= 0xffffff)
  )
    throw new RangeError("Invalid palace door dimensions, pose, LOD or colour");
  const owner = key(id),
    port = passageAttachment(id, id + ".socket", socket, "sweep");
  const axes = frame(socket),
    half = width / 2,
    faces = prism(axes, half, height);
  const { contact, digest } = await solid(faces);
  const colors = palette(bronze, stone);
  const parts: AssetPart[] = [],
    slots: SurfaceSlot[] = [];

  const bindings = new Map<string, SurfaceSlot>();
  /** @param name - Stable assembly address. @param role - Catalog type.
   * @param parent - Semantic parent in the shared room frame. @param paints -
   * Admitted appearances. Every LOD carries hits for each of these parts. */
  function declare(
    name: string,
    role: TerminalRole,
    parent: string | undefined,
    paints: TerminalPaint[],
  ) {
    const part = key(name);
    parts.push({
      id: part,
      type: terminalKey("part." + role),
      pose: origin,
      ...(parent ? { parent: key(parent) } : {}),
    });

    for (const paint of paints) {
      const slot: SurfaceSlot = {
        id: key(name + "." + paint),
        part,
        substance: terminalKey(terminalFinishes[paint]),
        appearance: terminalKey(paint),
        optical: { kind: "opaque" },
      };
      slots.push(slot);
      bindings.set(slot.id, slot);
    }
  }
  const left = id + ".left",
    right = id + ".right",
    lintel = id + ".head",
    seal = id + ".joint";
  declare(id, "door", undefined, ["bronze"]);
  declare(lintel, "head", id, ["stone", "gilt"]);
  declare(seal, "joint", id, ["seal"]);
  for (const side of [left, right]) {
    declare(side, "leaf", id, ["bronze"]);
    declare(side + ".post", "post", id, ["stone"]);
    declare(side + ".rail", "rail", side, ["gilt"]);
    for (const name of ["lower", "upper"])
      declare(side + "." + name, "panel", side, ["bronze", "gilt", "chased"]);
    declare(side + ".stripe", "stripe", side, ["accent", "bronze"]);
  }
  // Jamb width and reveal depth are bounded even at the 2 m minimum. The
  // central gasket has positive area, removing the usual two-leaf light leak.
  const jamb = Math.min(0.16, width * 0.055),
    head = Math.min(0.2, height * 0.066);
  const top = height - head,
    joint = Math.min(0.011, width * 0.003),
    border = Math.min(0.092, width * 0.035);
  const line = joint + Math.min(0.026, width * 0.007);
  const plates = new Leaves(id, axes, lod, 1);
  const geometry = plates.build((m) => {
    // The rear, floor return and soffit are full faces. The single front
    // prism quad is intentionally *not* drawn; panels partition it exactly.
    m.select(id);
    m.face("bronze", axes.normal(1), ...faces[1]);
    m.face("bronze", axes.normal(0, -1), ...faces[2]);
    m.select(lintel);
    m.face("stone", axes.normal(0, 1), ...faces[3]);
    m.field([-half, top + 0.025, half, height], "stone");
    m.field([-half, top, half, top + 0.025], "gilt");
    m.select(seal);
    m.field([-joint, 0, joint, top], "seal");
    for (const side of [left, right]) {
      const first = side === left;
      m.select(side + ".post");
      if (first) m.face("stone", axes.normal(0, 0, -1), ...faces[4]);
      else m.face("stone", axes.normal(0, 0, 1), ...faces[5]);
      m.field(first ? [-half, 0, -half + jamb, top] : [half - jamb, 0, half, top], "stone");
      m.select(side + ".stripe");
      m.stripe(first ? -line : joint, first ? -joint : line, top);
      const leaf: Rect = first ? [-half + jamb, 0, -line, top] : [line, 0, half - jamb, top];
      const outer = inset(leaf, border),
        inner = inset(outer, border * 0.24);
      m.select(side);
      m.ring(leaf, outer, "bronze");
      m.select(side + ".rail");
      m.ring(outer, inner, "gilt");
      const [l, b, r, t] = inner,
        split = b + (t - b) * 0.31;
      // Both cassettes meet at exactly the same coordinate. Coarse levels
      // simplify the chase but keep the physical panel boundary selectable.
      for (const upper of [false, true]) {
        const rect: Rect = upper ? [l, split, r, t] : [l, b, r, split];
        m.select(side + (upper ? ".upper" : ".lower"));
        let field = rect;
        if (lod < 2) {
          const edge = inset(rect, border * 0.55);
          field = inset(edge, border * 0.31);
          m.ring(rect, edge, "bronze", 0, 0.014);
          m.ring(edge, field, "gilt", 0.014, 0);
        }
        if (upper) m.arch(field, first);
        else m.field(field, "chased");
      }
    }
  });
  const meshes = geometry.map((g): GalleryMesh => {
    const paint = g.id.slice(id.length + 1) as TerminalPaint;
    const surfaces = g.surfaces.map((range) => {
      const slot = bindings.get(range.slot);
      if (!slot) throw new RangeError("Unregistered terminal surface " + range.slot);
      return { ...range, part: slot.part };
    });
    return {
      part: id,
      material: terminalKey(paint),
      ...colors[paint],
      positions: g.positions,
      normals: g.normals,
      indices: g.indices,
      surfaces,
    };
  });
  const extreme = (axis: 0 | 1 | 2, reduce: typeof Math.min) =>
    reduce(...faces.flat().map((v) => v[axis]));
  const construction: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "exact",
    bounds: {
      min: [extreme(0, Math.min), extreme(1, Math.min), extreme(2, Math.min)],
      max: [extreme(0, Math.max), extreme(1, Math.max), extreme(2, Math.max)],
    },
    parts,
    slots,
    attachments: [port],
    supports: [],
    body: { kind: "static" },
    fracture: { kind: "none", reason: terminalKey("fixed") },
    colliders: [
      {
        id: key(id + ".solid"),
        part: owner,
        response: "solid",
        pose: origin,
        shape: { kind: "mesh", digest },
      },
    ],
    // A conservative three independent XYZ/normal pairs plus Uint16 indices
    // cost 78 bytes per triangle. Omitted engraving never moves the envelope.
    lods: ([384, 256, 128] as const).map((maxTriangles, level) => ({
      level,
      deviation: level === 0 ? 0 : level === 1 ? 0.001 : 0.014,
      maxTriangles,
      maxBytes: maxTriangles * 78,
      ports: [port.id],
      exactParts: parts.map((p) => p.id),
    })),
  };
  return { meshes, contact, construction, port };
}
