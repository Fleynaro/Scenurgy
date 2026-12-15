import {
  sealAssetRecipe,
  validateBuiltAsset,
  type AssetConstruction,
  type AssetPart,
  type SurfaceSlot,
  type LocalPose,
  type MotionVec,
  type ColliderRecipe,
  type GeometryBatch,
} from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol, canonicalHash } from "@scenurgy/contracts";
import { deck, sill, layout, leaf } from "./layout";
import { Fittings } from "./interior";
import { eachPlate } from "./skin";
import type { Controls } from "./index";

const key = (s: string) => parseSymbol("star-wars:a6." + s, "/a6");
const local = (s: string) => parseLocalId(s, "/a6");
function role(id: string) {
  return id.slice(id.lastIndexOf(".") + 1).replace(/[0-9]+$/u, "") || "group";
}
function medium(finish: string) {
  if (finish === "glass" || finish === "bulb") return key("glass");
  if (finish === "rubber" || finish === "floor") return key("elastomer");
  if (finish === "seat") return key("fabric");
  if (finish === "instrument" || finish === "green" || finish === "red" || finish === "display")
    return key("indicator");
  return key("metal");
}
const pose = (position: MotionVec): LocalPose => ({ position, rotation: [0, 0, 0, 1] });
/** Survey the physical and optical interfaces without allocating unrequested
 * LOD buffers. Joint pivots live in body coordinates: a common rest frame
 * keeps shared vertex ranges, child stations and install-time hinges aligned. */
export function construction(p: Controls): AssetConstruction {
  const rig = layout(p);
  const parts = new Map<string, AssetPart>(),
    slots = new Map<string, SurfaceSlot>();
  const register = (part: string) => {
    if (parts.has(part)) return;
    const parent = part.slice(0, Math.max(0, part.lastIndexOf(".")));
    if (parent) register(parent);
    parts.set(part, {
      id: local(part),
      type: key(role(part)),
      pose: pose([0, 0, 0]),
      ...(parent && { parent: local(parent) }),
    });
  };
  const supports = rig.stations.map(({ hub: [x, , z], station }) => ({
    id: local(station + ".contact"),
    part: local(station + ".wheel"),
    contract: key("contact"),
    version: 1,
    pose: pose([x, 0, z]),
    mode: "requiresSupport" as const,
    required: true,
    tolerance: 0.03,
    loadNewtons: (9.81 * rig.handling.massKg) / 10,
  }));
  const attachments = [
    {
      id: local("a6.threshold"),
      part: local("a6.port.frame"),
      contract: key("gangway"),
      version: 1,
      pose: {
        position: [sill * p.width, deck, -3] as const,
        rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] as const,
      },
      required: true,
      tolerance: 0.015,
    },
    ...rig.seats.map((s) => ({
      id: local(s.part + ".hip"),
      part: local(s.part),
      contract: key("seat"),
      version: 1,
      pose: pose(s.support),
      required: true,
      tolerance: 0.01,
    })),
  ];
  const colliders: ColliderRecipe[] = [];
  const box = (
    part: string,
    id: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
  ) => {
    colliders.push({
      id: local(id),
      part: local(part),
      response: "solid",
      pose: pose([x * p.width, y, z]),
      shape: { kind: "box", size: [w * p.width, h, l] },
    });
  };
  box("a6.saloon.deck", "deck", 0, 12.67, -5, 6.12, 0.26, 22);
  box("a6.joint.aisle", "aisle", 0, 12.67, 10.5, 2.54, 0.26, 9);
  box("a6.cab.deck", "cab", 0, 12.67, 19.29, 6.22, 0.26, 8.58);
  box("a6.port.frame", "approach", 4.45, 12.7, -3, 2.91, 0.2, 3.78);
  box("a6.port.frame", "left", 4.54, 14.14, -4.91, 2.77, 2.72, 0.115);
  box("a6.port.frame", "right", 4.54, 14.14, -1.09, 2.77, 2.72, 0.115);
  box(leaf, "boarding", sill + 0.09, 14.165, -3, 0.18, 2.73, 3.76);
  const lods = [0, 1, 2].map((level) => {
    const exactParts = new Set<AssetPart["id"]>();
    const visit = (part: string, paint: string) => {
      const id = part + "." + paint;
      register(part);
      exactParts.add(local(part));
      if (!slots.has(id))
        slots.set(id, {
          id: local(id),
          part: local(part),
          appearance: key(paint),
          substance: medium(paint),
          optical:
            paint === "glass" ? { kind: "transmissive", transmittance: 0.66 } : { kind: "opaque" },
        });
    };
    eachPlate(level, (id, paint, bindings) => {
      for (const { part } of bindings) visit(part, paint);
    });
    const draft = new Fittings("a6.fittings", p, level, 1, p.width);
    draft.describe(visit, rig);
    return {
      level,
      ports: [...supports, ...attachments].map((port) => port.id),
      exactParts: [...exactParts],
      deviation: level === 0 ? 0 : level === 1 ? 0.45 : 3.6,
      maxTriangles: level === 0 ? 67000 : level === 1 ? 41000 : 18000,
      maxBytes: (level === 0 ? 5 : level === 1 ? 4 : 2) * 1024 * 1024,
    };
  });
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    body: { kind: "kinematic" },
    bounds: {
      min: [-rig.halfWidth, -0.002, -rig.halfLength],
      max: [rig.halfWidth, rig.height, rig.halfLength],
    },
    parts: [...parts.values()],
    slots: [...slots.values()],
    supports,
    colliders,
    attachments,
    lods,
    fracture: { kind: "none", reason: key("articulated") },
  };
}
/** Gallery-only authoritative recipe, not a saved world or prepared vehicle
 * instance. Check exact indices and budgets before installing motion. */
export async function verify(p: Controls, level: number, geometry: GeometryBatch[]) {
  const revision = await canonicalHash({ namespace: "star-wars", version: "1.0.0-a6.1" });
  const recipe = await sealAssetRecipe({
    provider: key("builder"),
    packageDigest: revision,
    catalog: await canonicalHash(["gallery", revision]),
    dependencyFingerprint: await canonicalHash([]),
    recipeVersion: 1,
    parameters: p,
    construction: construction(p),
  });
  const report = validateBuiltAsset(recipe, {
    schemaVersion: 1,
    recipe: recipe.digest,
    level,
    geometry,
  });
  return {
    report,
    semantics: (part: string, paint: string) => ({
      partType: key(role(part)),
      substance: medium(paint),
    }),
  };
}
