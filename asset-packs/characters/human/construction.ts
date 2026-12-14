import type {
  AssetConstruction,
  AssetPart,
  AttachmentPort,
  LocalPose,
  SupportPort,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { body } from "./body";
import { head } from "./head";
import { Draft, type V } from "./mesh";
import { finish, substrate } from "./materials";
import { key, type Human } from "./parameters";

/** Caps apply to all legal wardrobes, including sparse offsets, skin,
 * uniformly sampled clips and vertex tints. The host independently measures
 * backing stores. The geometric allowances include fine locks and cuffs. */
export const limits = [
  { maxTriangles: 50000, maxBytes: 8 * 1024 * 1024, deviation: 0 },
  { maxTriangles: 24000, maxBytes: 4 * 1024 * 1024, deviation: 0.055 },
  { maxTriangles: 10500, maxBytes: 2 * 1024 * 1024, deviation: 0.12 },
] as const;

/** @param id - Local component key. @returns Valid SDK identity. */
const local = (id: string) => parseLocalId(id, "/characters/id");
/** @param at - Absolute rest landmark. @param origin - Owner datum.
 * @returns Pose in the parallel axes of the parent frame. */
function relative(at: V, origin: V): LocalPose {
  return {
    position: [at[0] - origin[0], at[1] - origin[1], at[2] - origin[2]],
    rotation: [0, 0, 0, 1],
  };
}

/** @param p - Resolved adult morphology and clothing.
 * @returns Ordered joint, component and deferred surface declarations. */
export function draft(p: Human, legacyRig = false): Draft {
  const d = new Draft(["hair", "brows"], undefined, legacyRig);
  body(d, p);
  head(d, p);
  return d;
}

/** @param d - Semantic construction and bind pose without tessellation.
 * @param p - Immutable recipe inputs.
 * @param extraStock - Optional finish-to-substance map for additional anatomy.
 * @returns One rest-state contract
 * for every LOD. Pose animation never moves a committed physical proxy. */
export function construction(
  d: Draft,
  p: Human,
  extraStock?: Readonly<Record<string, string>>,
): AssetConstruction {
  const datums = new Map(d.parts.map((part) => [part.id, part.at]));
  /** @param name - Required body landmark. @returns Asset-space position. */
  function at(name: string): V {
    const point = datums.get(name);
    if (!point) throw Error("Missing human part " + name);
    return point;
  }
  const parts: AssetPart[] = [],
    slots: SurfaceSlot[] = [];
  for (const { id, type, parent, at: origin, surface } of d.parts) {
    const part = local(id);
    parts.push({
      id: part,
      type: key(type),
      pose: relative(origin, parent ? at(parent) : [0, 0, 0]),
      ...(parent ? { parent: local(parent) } : {}),
    });
    if (!surface) continue;
    const paint = surface.paint;
    const substance = substrate(p, paint) ?? extraStock?.[paint];
    if (!substance) throw Error("Missing human substrate " + paint);
    slots.push({
      id: part,
      part,
      substance: key(substance),
      appearance: finish(paint),
      optical: { kind: "opaque" },
    });
  }
  const attachments: AttachmentPort[] = [],
    supports: SupportPort[] = [];
  for (const side of ["left", "right"]) {
    const foot = side + "Foot",
      hand = side + "Hand";
    const [x, , z] = at(foot);
    // Two independent load-bearing centres at the sole. The nominal load
    // is a placement allowance for a standing figure, not a medical estimate.
    supports.push({
      id: local(side + ".sole"),
      part: local(foot),
      contract: key("ground"),
      version: 1,
      mode: "requiresSupport",
      required: true,
      loadNewtons: 600,
      tolerance: 0.001,
      pose: relative([x, 0, z], at(foot)),
    });
    // The wrist datum survives all jackets, hand sizes and detail levels.
    attachments.push({
      id: local(side + ".wrist"),
      part: local(hand),
      contract: key("wrist"),
      version: 1,
      required: true,
      tolerance: 0.002,
      pose: relative(at(hand), at(hand)),
    });
  }
  const ports = [...attachments, ...supports].map((a) => a.id);
  const height = p.height;
  // A standing locomotion capsule approximates the trunk and hips.
  // Limbs extend outside it. Use slot ranges for optical evidence.
  const radius = height * (0.108 + 0.027 * p.fat + 0.013 * p.muscle);
  const span = height * 0.36;
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: [-span, 0, -height * 0.31], max: [span, height * 1.16, height * 0.22] },
    parts,
    slots,
    attachments,
    supports,
    colliders: [
      {
        id: local("stance"),
        part: local("body"),
        response: "solid",
        pose: relative([0, height * 0.5, 0], at("body")),
        shape: { kind: "capsule", radius, segmentLength: height - 2 * radius },
      },
    ],
    body: { kind: "kinematic" },
    fracture: { kind: "none", reason: key("articulated") },
    lods: limits.map((limit, level) => ({
      ...limit,
      level,
      ports,
      exactParts: d.parts
        .filter((part) => part.surface && part.surface.last >= level)
        .map((part) => local(part.id)),
    })),
  };
}
