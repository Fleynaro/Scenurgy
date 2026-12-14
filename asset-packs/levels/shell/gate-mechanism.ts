import type { Vec2, Vec3 } from "@scenurgy/contracts";
import {
  mountMechanismControl,
  type MechanismControl,
  type MechanismOutput,
} from "@scenurgy/asset-sdk/mechanisms";
import type { Door } from "../plan/spec";
import { offset, type Socket } from "../plan/spatial";
import { section, shoulder } from "./section";
import type { Skin } from "./surface";

/** Rigid frame shared by a mounted aperture's mesh and its control. Heading
 * uses Levels' +X forward, +Y up, +Z transverse at yaw=0. */
export interface GateMount {
  readonly origin: Vec3;
  readonly yaw: number;
  /** Actual semantic owner prefix written by the composing Skin. */
  readonly owner: string;
  /** Stable occurrence address, independent of build order or LOD. */
  readonly path: readonly string[];
}

/** Apply the same rigid placement to a reusable module's mechanism as to
 * its geometry. Vectors rotate around the origin; points also translate. */
export function mountGateControl(control: MechanismControl, mount: GateMount): MechanismControl {
  // Levels heads along +X at yaw=0 and +Z at +π/2. In the SDK's
  // proper +Y quaternion that heading convention is a negative rotation.
  return mountMechanismControl(control, {
    pose: {
      position: mount.origin,
      rotation: [0, -Math.sin(mount.yaw / 2), 0, Math.cos(mount.yaw / 2)],
    },
    path: mount.path,
    part: (part) => mount.owner + "." + part,
  });
}

/** A visible strike clearance either side of the leaf plane, in metres. */
const plane = 0.014;
/** Panel thickness in metres; promises no new World physics representation. */
const thickness = 0.055;
/** Visual gap between the retracted leaf and the aperture edge, metres. */
const clearance = 0.04;
/** Runtime ticks at 60 Hz; the full range takes 1.5 seconds. */
const travel = 90;
type Leaf = Extract<MechanismOutput, { kind: "translate" | "hinge" }>;

/** Generate both the bind-position leaf and its trajectory from the same
 * canonical aperture. Open cuts retain the real render geometry: changing a
 * control never asks the planner, builder, worker or contact mesh to rebuild.
 * Gallery and interactive World use this version; the signed static World
 * gate is untouched. */
export function buildGalleryGate(
  skin: Skin,
  socket: Socket,
  kind: Exclude<Door, "none">,
  isOpen: boolean,
  path: readonly string[],
): MechanismControl {
  return describeGate(skin, socket, kind, isOpen, path, skin);
}

/** The same local door contract is available without a mesh emitter. The
 * World host passes a trusted aperture, not worker or archived controls.
 * Optional triangles use exactly the descriptors returned by this call. */
export function describeGate(
  frame: Pick<Skin, "prefix" | "lod">,
  socket: Socket,
  kind: Exclude<Door, "none">,
  isOpen: boolean,
  path: readonly string[],
  skin?: Skin,
): MechanismControl {
  const outline = section(socket);
  const { width, height, at, yaw } = socket;
  const id = "door." + kind;
  const initial = isOpen ? 1 : 0;
  const outputs: Leaf[] = [];
  const vertex = (poly: readonly Vec2[], i: number): Vec2 => {
    const p = poly[i];
    if (!p) throw new RangeError("Missing gate profile vertex");
    return p;
  };
  const toWorld = ([x, y, z]: Vec3, leaf: Leaf): Vec3 => {
    if (!initial) return offset(at, yaw, x, z, y);
    if (leaf.kind === "translate") {
      const [dx, dy, dz] = leaf.delta;
      return offset(at, yaw, x + dx, z + dz, y + dy);
    }
    // Rotation about +Y sends +Z toward +X (right-handed quaternion).
    const [px, , pz] = leaf.pivot,
      c = Math.cos(leaf.radians),
      s = Math.sin(leaf.radians);
    return offset(at, yaw, px + c * (x - px) + s * (z - pz), pz - s * (x - px) + c * (z - pz), y);
  };
  /** Extrude the polygon on both sides so a free leaf has real edges.
   * The profile is convex for non-iris doors. An iris uses only one edge
   * sector per leaf, joined at the centre, hence each wedge is also convex. */
  const panel = (leaf: Leaf, poly: readonly Vec2[]) => {
    outputs.push(leaf);
    if (!skin) return;
    const p = ([z, y]: Vec2, side: number) => toWorld([plane + (side * thickness) / 2, y, z], leaf);
    const first = poly[0];
    if (!first) return;
    for (let i = 0; i < poly.length; i++) {
      const a = vertex(poly, i),
        b = vertex(poly, (i + 1) % poly.length);
      if (i > 0 && i < poly.length - 1) {
        skin.tri(leaf.part, "wall", p(first, 1), p(a, 1), p(b, 1));
        skin.tri(leaf.part, "wall", p(first, -1), p(b, -1), p(a, -1));
      }
      skin.quad(leaf.part, "steel", p(a, -1), p(b, -1), p(b, 1), p(a, 1));
    }
  };
  /** Accessories inherit the owning leaf's motion, but retain independent
   * visual/semantic owners (a handle is not an anonymous face of the leaf). */
  const fitting = (
    leaf: Leaf,
    name: string,
    paint: "rib" | "accent" | "steel",
    [x, y, z]: Vec3,
    [along, across, tall]: Vec3,
  ) => {
    const part = id + "." + name;
    outputs.push({ ...leaf, part });
    if (!skin) return;
    skin.box(
      part,
      paint,
      toWorld([plane + x, y, z], leaf),
      yaw - (initial && leaf.kind === "hinge" ? leaf.radians : 0),
      along,
      across,
      tall,
    );
  };

  if (kind === "split") {
    // Divide at the true vertical centre, not by indexing a fan about the
    // aperture centre. Each correct half can travel sideways out of the opening.
    const left = outline.slice(0, shoulder + 1);
    const right = outline.slice(shoulder + 1);
    for (const [side, poly] of [
      [-1, [...left, [0, height] as Vec2, [0, 0] as Vec2]],
      [1, [[0, height] as Vec2, ...right, [0, 0] as Vec2]],
    ] as const) {
      const name = side < 0 ? "left" : "right";
      const leaf: Leaf = {
        part: id + ".leaf." + name,
        kind: "translate",
        // A full span leaves both the doorway and the swept corridor clear,
        // even if a chamfer narrows the wall significantly at the sill.
        delta: [-0.045, 0, side * (width / 2 + clearance)],
      };
      panel(leaf, poly);
      fitting(
        leaf,
        name + ".warning",
        "accent",
        [-0.031, height / 2, side * 0.09],
        [0.029, 0.041, height * 0.35],
      );
    }
  } else if (kind === "swing") {
    const leaf: Leaf = {
      part: id + ".leaf",
      kind: "hinge",
      // Use the widest local jamb offset so a chamfered contour cannot
      // protrude through the swing axis. Swing toward the approach.
      pivot: [plane, 0, -width / 2],
      axis: [0, 1, 0],
      radians: -Math.PI / 2,
    };
    panel(leaf, outline);
    fitting(
      leaf,
      "handle",
      "steel",
      [-0.063, Math.min(1.1, height * 0.55), width * 0.24],
      [0.12, 0.055, 0.19],
    );
  } else if (kind === "shutter") {
    const leaf: Leaf = {
      part: id + ".leaf",
      kind: "translate",
      delta: [0, height + 0.05, 0],
    };
    panel(leaf, outline);
    for (let i = 1; i < shoulder; i++) {
      const a = vertex(outline, i);
      // Finer ribs represent separate roll-up slats, but the first
      // runtime model moves the whole panel up like a guillotine.
      if (frame.lod < 2 || i % 3 === 0)
        fitting(leaf, "slat." + String(i), "rib", [-0.028, a[1], 0], [0.029, -a[0] * 1.96, 0.036]);
    }
  } else {
    // Retract opposing sectors radially. This is a segmented sliding iris,
    // not a mechanical camera-leaf cam; real pockets belong to the host wall.
    const center: Vec2 = [0, height / 2];
    for (let i = 0; i < outline.length; i += 3) {
      const rim = Array.from({ length: Math.min(3, outline.length - i) + 1 }, (_, j) =>
        vertex(outline, (i + j) % outline.length),
      );
      const [z, y] = vertex(rim, Math.floor(rim.length / 2));
      const dy = y - center[1],
        magnitude = Math.hypot(z, dy);
      if (magnitude <= 1e-8) throw new RangeError("Collapsed iris radial axis");
      const u = z / magnitude,
        v = dy / magnitude,
        project = ([lateral, vertical]: Vec2) => lateral * u + vertical * v;
      const wedge = [center, ...rim];
      // Separate the sector from the complete opening by an actual support
      // line. The middle rim radius alone is too short on tapered sections:
      // a neighbouring apex can still cut across the translated leaf.
      const distance =
        Math.max(...outline.map(project)) - Math.min(...wedge.map(project)) + clearance;
      panel(
        {
          part: id + ".leaf." + String(i / 3),
          kind: "translate",
          delta: [-0.045, v * distance, u * distance],
        },
        wedge,
      );
    }
  }
  return mountGateControl(
    { id: "open", label: "Bulkhead opening", initial, durationTicks: travel, outputs },
    { origin: at, yaw, owner: frame.prefix, path },
  );
}
