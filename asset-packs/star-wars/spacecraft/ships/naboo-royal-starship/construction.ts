import type { AssetConstruction, ColliderRecipe, LocalPose } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { assemble, royalAnchors } from "./assembly";
import { legs } from "./gear";
import { section } from "./hull";
import { kind, paint } from "./identity";
import { podDimensions } from "./nacelles";
import type { RoyalControls } from "./parameters";
import { slot } from "./skin";
import type { Feature } from "./skin";

/** Absolute ceilings. Even completely disjoint triangles cost no more than
 * 3 × (24 bytes for position/normal + 16 for optional tint + 2 for a short index). */
export const limits = [32000, 12000, 3500].map((maxTriangles) => ({
  maxTriangles,
  maxBytes: maxTriangles * 126,
}));
const id = (s: string) => parseLocalId(s, "");
const identity: LocalPose["rotation"] = [0, 0, 0, 1];
/** @param p - Complete assignment. @returns A mesh-free recipe with one
 * occurrence per physical feature and LOD-independent contact proxies.
 * The same drawing is traversed again at build time, *only* for requested surfaces. */
export function construction(p: RoyalControls): AssetConstruction {
  const features: Feature[] = [],
    origins = new Map<string, Vec3>();
  const scale = p.length / 76;
  const metric = ([x, y, z]: Vec3): Vec3 => [x * scale, y * scale, z * scale];
  assemble(p, (f) => {
    features.push(f);
    origins.set(f.name, f.centre);
  });
  // Shape descriptors are easy to author in common drawing coordinates.
  // SDK poses must instead be relative to their owning part, including feet.
  const relative = ([x, y, z]: Vec3, parent?: string): Vec3 => {
    if (!parent) return metric([x, y, z]);
    const centre = origins.get(parent);
    if (!centre) throw new Error("Unknown Nubian parent: " + parent);
    return metric([x - centre[0], y - centre[1], z - centre[2]]);
  };
  const anchors = royalAnchors(p);
  const attachments = anchors.boarding
    ? [
        {
          id: id("boarding"),
          part: id("sill"),
          contract: starKey("boardingDeck"),
          version: 1,
          pose: { position: [0, 0, 0] as Vec3, rotation: anchors.boarding.rotation },
          tolerance: 0.001,
          required: true,
        },
      ]
    : [];
  const colliders: ColliderRecipe[] = [];
  const box = (part: string, key: string, point: Vec3, size: Vec3, roll = 0) => {
    colliders.push({
      id: id(part + "." + key),
      part: id(part),
      response: "solid",
      pose: {
        position: relative(point, part),
        rotation: [0, 0, Math.sin(roll / 2), Math.cos(roll / 2)],
      },
      shape: { kind: "box", size: metric(size) },
    });
  };
  // The free spaces under the wings and between the finials must stay open.
  // A sequence of short slabs follows the fuselage taper better than an AABB.
  for (let i = 0; i < 16; i++) {
    const z = -24 + i * 4,
      part = z < -17 ? "afterbody" : z > 9 ? "prow" : "shell";
    const r = section(p, z);
    box(
      part,
      "rib" + String(i),
      [0, r.height + (r.crown - r.belly) * 0.5, z],
      [r.width * 1.7, r.belly + r.crown, 4],
    );
  }
  const pods = podDimensions(p);
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? "port" : "starboard",
      pod = side + ".pod",
      x = sign * pods.offset;
    box(pod, "case", [x, pods.axis, -9.5], [pods.radius * 1.9, pods.radius * 1.9, 24.5]);
    box(
      pod + ".finial",
      "spine",
      [x, pods.axis, -29.75],
      [pods.radius * 0.42, pods.radius * 0.42, 16.5],
    );
    box(
      side + ".foil",
      "spar",
      [(10.5 * sign * p.beam) / 100, 5.6, -12 + p.sweep * 0.6],
      [(11 * p.beam) / 100, 0.8, 9],
    );
  }
  box(
    "bridge",
    "crown",
    [0, section(p, -3).height + section(p, -3).crown, -3],
    [(((6.8 * p.beam) / 100) * p.bridgeWidth) / 100, (4.4 * p.bridgeHeight) / 100, 11],
  );
  if (anchors.boarding) {
    const b = anchors.boarding,
      depth = b.depth / scale;
    box(
      "sill",
      "deck",
      [b.position[0] / scale - depth / 2, b.position[1] / scale - 0.065, 22],
      [depth, 0.13, 1.65],
    );
  }
  if (p.landingGear)
    for (const { name, foot, head } of legs(p)) {
      const dx = head[0] - foot[0],
        dy = head[1] - foot[1];
      box(
        name,
        "leg",
        [foot[0] + dx / 2, foot[1] + dy / 2, foot[2]],
        [0.34, Math.hypot(dx, dy), 0.34],
        -Math.atan2(dx, dy),
      );
      box(name + ".skid", "contact", [foot[0], 0.115, foot[2]], [2 * 0.87 * 0.46, 0.23, 2 * 0.87]);
    }
  const halfBeam = Math.max((16 * p.beam) / 100, pods.offset + 1.1 * pods.radius);
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: metric([-halfBeam, 0, -38]), max: metric([halfBeam, 12, 38]) },
    parts: features.map((f) => ({
      id: id(f.name),
      type: kind(f.role),
      ...(f.parent ? { parent: id(f.parent) } : {}),
      pose: { position: relative(f.centre, f.parent), rotation: identity },
    })),
    slots: features.map((f) => ({
      id: slot(f.name),
      part: id(f.name),
      appearance: paint(f.finish),
      substance: starKey(f.finish === "glazing" || f.finish === "light" ? "lens" : "alloy"),
      // The visor is dark, backed exterior glazing. No invented transparent
      // view into a nonexistent interior, even from a grazing pick ray.
      optical: { kind: "opaque" },
    })),
    colliders,
    body: { kind: "kinematic" },
    supports: [],
    attachments,
    fracture: { kind: "none", reason: starKey("rigidExterior") },
    lods: limits.map((limit, level) => ({
      ...limit,
      level,
      deviation: scale * (level === 0 ? 0 : level === 1 ? 0.24 : 0.9),
      ports: attachments.map((a) => a.id),
      exactParts: features.filter((f) => (f.through ?? 2) >= level).map((f) => id(f.name)),
    })),
  };
}
