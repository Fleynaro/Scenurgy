import type {
  AssetConstruction,
  AttachmentPort,
  ColliderRecipe,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { coatKey, typeKey } from "./identity";
import { slotId } from "./geometry";
import { layout, proportions, tailDatum } from "./layout";
import type { NabooN1Controls } from "./parameters";

/** @param name - Asset-local key. @returns The validated identity. */
const local = (name: string) => parseLocalId(name, "");
const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
/** The default berth receives the visual tail tip without claiming a mechanical
 * connection or load-bearing support. Dimensions cover the first 35 cm of
 * the 11 m standard shape. A thicker custom finial needs extra clearance. */
export const N1_BERTH_CLEARANCE = { radius: 0.06, depth: 0.35 } as const;
export const n1Berth: AttachmentPort = {
  id: local("berth"),
  part: local("tail"),
  contract: starKey("n1-berth"),
  version: 1,
  pose: { position: tailDatum, rotation: [0, 1, 0, 0] },
  tolerance: 0.001,
  required: true,
};
/** Charge a strict upper bound on both payload and temporary memory.
 * A loft of at least two rings shares vertices. Even two-column arcs
 * use at most 1.5 tuples per triangle. Position, normal and optional RGBA
 * cost 40 bytes per tuple, plus six index bytes per triangle. Reserving
 * 78 bytes per triangle leaves headroom for the compact station tables.
 */
export const limits = [11500, 6950, 3300].map((maxTriangles, level) => ({
  maxTriangles,
  maxBytes: 78 * maxTriangles,
  deviation: level === 0 ? 0 : level === 1 ? 0.045 : 0.145,
}));

/** @param p - Admitted body and finish controls. @returns LOD-independent SDK construction.
 * Geometry and interfaces all use one asset frame. The hierarchy describes
 * semantic ownership, not hidden transforms that an importer must guess.
 */
export function construction(p: NabooN1Controls): AssetConstruction {
  const skins = layout(p);
  const { scale, offset, radius } = proportions(p);
  const metres = ([x, y, z]: Vec3): Vec3 => [scale * x, scale * y, scale * z];
  const colliders: ColliderRecipe[] = [];
  /** @param name - Assembly owner. @param at - Box centre, local metres.
   * @param size - Full box extents. Coarse static contacts do not supply optical truth. */
  function box(name: string, at: Vec3, size: Vec3) {
    colliders.push({
      id: local(name + ".proxy"),
      part: local(name),
      response: "solid",
      pose: { ...origin, position: metres(at) },
      shape: { kind: "box", size: metres(size) },
    });
  }
  box("hull", [0, 0.8, 0.62], [(1.56 * p.bodyWidth) / 100, 1.6, 3.82]);
  box("nose", [0, 0.68, 3.42], [(1.12 * p.bodyWidth) / 100, 0.73, 1.78]);
  box("tail", [0, 1.054, -3.34], [(0.23 * p.tailGauge) / 100, 0.23, 4.32]);
  box(
    "canopy",
    [0, 1.5 + 0.003 * p.canopyHeight, 0.23],
    [(0.7 * p.canopyWidth) / 100, 0.006 * p.canopyHeight, (1.5 * p.canopyLength) / 100],
  );
  for (const [side, sign] of [
    ["port", -1],
    ["starboard", 1],
  ] as const) {
    box(
      side + ".wing",
      [(sign * offset) / 2, 0.592, 2.455 - p.sweep / 200],
      [offset, (0.29 * p.wingThickness) / 100, 1.63],
    );
    box(side + ".nacelle", [sign * offset, 0.677, 2.375], [1.75 * radius, 1.75 * radius, 5.05]);
  }
  const halfSpan = offset + radius,
    top = Math.max(
      1.5 + (0.65 * p.canopyHeight) / 100,
      p.dome ? 1.613 + (0.287 * p.domeSize) / 100 : 0,
    );
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: metres([-halfSpan, 0, -5.5]), max: metres([halfSpan, top, 5.5]) },
    parts: skins.map((s) => ({
      id: local(s.name),
      type: typeKey(s.structure),
      pose: origin,
      ...(s.parent ? { parent: local(s.parent) } : {}),
    })),
    // The silvered canopy is intentionally opaque. Optical queries should
    // not see a fabricated interior through a cosmetic exterior.
    slots: skins.map((s) => ({
      id: slotId(s.name),
      part: local(s.name),
      substance: starKey(s.finish === "glass" ? "lens" : "alloy"),
      appearance: coatKey(s.finish),
      optical: { kind: "opaque" },
    })),
    attachments: [{ ...n1Berth, pose: { ...n1Berth.pose, position: metres(tailDatum) } }],
    supports: [],
    colliders,
    body: { kind: "static" },
    fracture: { kind: "none", reason: starKey("rigidExterior") },
    lods: limits.map((limit, level) => ({
      ...limit,
      level,
      deviation: limit.deviation * scale,
      ports: [n1Berth.id],
      exactParts: skins.filter((s) => level <= (s.last ?? 2)).map((s) => local(s.name)),
    })),
  };
}
