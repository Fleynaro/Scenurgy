import { parseSymbol } from "@scenurgy/contracts";
import type {
  AssetConstruction,
  AssetPart,
  AttachmentPort,
  BodyRecipe,
  ColliderRecipe,
  FracturePolicy,
  SupportPort,
  SurfaceSlot,
} from "./construction";
import {
  budget,
  checkBounds,
  checkDigest,
  checkPose,
  choice,
  indexIds,
  integer,
  invalid,
  positive,
  refs,
  tuple,
  vector,
} from "./check-values";

/** Bounded prepared references reused by the geometry validator. */
export interface ConstructionIndex {
  /** Local parts. */ readonly parts: ReadonlyMap<string, AssetPart>;
  /** Slot definitions used by emitted surface ranges. */ readonly slots: ReadonlyMap<
    string,
    SurfaceSlot
  >;
  /** All interfaces in the shared port key namespace. */ readonly ports: ReadonlyMap<
    string,
    AttachmentPort
  >;
}

/**
 * Validate the interlocking prepared records before any buffers are installed.
 * Parent ownership is checked with an iterative marked traversal. Each part
 * enters a walk at most once, including when parents follow their children.
 * @param construction - Prepared candidate data scoped to this asset.
 * @param maxRecords - Aggregate count permitted across construction tables.
 * @returns Resolved reference indexes for validating the built representation.
 */
export function checkConstruction(
  construction: AssetConstruction,
  maxRecords: number,
): ConstructionIndex {
  const { parts, slots, attachments, supports, colliders, lods, fracture } = construction;
  // The saved representation is canonical plain data. Require JSON arrays
  // explicitly so an iterable string cannot masquerade as an empty table.
  if (![parts, slots, attachments, supports, colliders, lods].every(Array.isArray))
    invalid("/construction", "Expected construction record arrays");
  choice(fracture.kind, ["none", "whole", "local"], "/construction/fracture/kind");
  choice(construction.accuracy, ["conservative", "exact"], "/construction/accuracy");
  const { pieces, bonds } = fracture.kind === "local" ? fracture : { pieces: [], bonds: [] };
  if (!Array.isArray(pieces) || !Array.isArray(bonds))
    invalid("/construction/fracture", "Expected fracture record arrays");
  if (
    parts.length +
      slots.length +
      attachments.length +
      supports.length +
      colliders.length +
      lods.length +
      pieces.length +
      bonds.length >
    maxRecords
  )
    budget("/construction", "Construction records exceed budget");
  if (![1].includes(construction.schemaVersion))
    invalid("/construction/schemaVersion", "Unsupported construction schema");
  checkBounds(construction.bounds, "/construction/bounds");
  const partIndex = checkHierarchy(parts);
  const slotIndex = indexIds(slots, "/construction/slots");
  for (const slot of slots) {
    const path = "/construction/slots/" + slot.id;
    if (!partIndex.has(slot.part)) invalid(path, "Surface slot has no owning part");
    parseSymbol(slot.substance, path + "/substance");
    parseSymbol(slot.appearance, path + "/appearance");
    choice(slot.optical.kind, ["opaque", "transmissive", "ignored"], path + "/optical/kind");
    if (
      slot.optical.kind === "transmissive" &&
      (!Number.isFinite(slot.optical.transmittance) ||
        slot.optical.transmittance < 0 ||
        slot.optical.transmittance > 1)
    )
      invalid(path + "/optical", "Optical transmission outside unit interval");
    if (slot.optical.kind === "ignored") parseSymbol(slot.optical.reason, path + "/optical/reason");
  }
  const allPorts = [...attachments, ...supports];
  const portIndex = indexIds(allPorts, "/construction/ports");
  for (const port of allPorts) {
    const path = "/construction/ports/" + port.id;
    if (!partIndex.has(port.part)) invalid(path, "Port has no owning part");
    parseSymbol(port.contract, path + "/contract");
    integer(port.version, path + "/version", 1);
    checkPose(port.pose, path + "/pose");
    choice(port.required, [true, false], path + "/required");
    if (!Number.isFinite(port.tolerance) || port.tolerance < 0)
      invalid(path + "/tolerance", "Invalid interface tolerance");
    if (port.clearance !== undefined) checkBounds(port.clearance, path + "/clearance");
  }
  for (const port of supports) {
    const path = "/construction/supports/" + port.id;
    choice(port.mode, ["supports", "requiresSupport"], path + "/mode");
    positive(port.loadNewtons, path + "/load");
  }
  checkCollision(colliders, construction.body, partIndex);
  checkFracture(fracture, supports, partIndex, slotIndex, construction.body, maxRecords);
  if (lods.length === 0) invalid("/construction/lods", "Expected at least the reference LOD");
  const requiredPorts = allPorts.filter((port) => port.required).map((port) => port.id);
  let deviation = 0;
  let levelRefs = 0;
  for (const [index, level] of lods.entries()) {
    const path = "/construction/lods/" + String(index);
    levelRefs += level.exactParts.length + level.ports.length + requiredPorts.length;
    if (levelRefs > maxRecords) budget(path, "LOD reference work exceeds budget");
    if (
      level.level !== index ||
      !Number.isFinite(level.deviation) ||
      level.deviation < deviation ||
      (index === 0 && level.deviation !== 0)
    )
      invalid(path, "LOD levels and geometric deviation must be ordered from exact reference");
    deviation = level.deviation;
    integer(level.maxTriangles, path + "/maxTriangles");
    integer(level.maxBytes, path + "/maxBytes");
    refs(level.exactParts, partIndex, path + "/exactParts");
    refs(level.ports, portIndex, path + "/ports");
    const retained = new Set(level.ports);
    if (requiredPorts.some((port) => !retained.has(port)))
      invalid(path + "/ports", "Required interface missing at this LOD");
  }
  return { parts: partIndex, slots: slotIndex, ports: portIndex };
}

/** @param parts - Candidate semantic hierarchy. @returns Validated map with known parents and proper transforms. */
function checkHierarchy(parts: readonly AssetPart[]): ReadonlyMap<string, AssetPart> {
  const index = indexIds(parts, "/construction/parts");
  const complete = new Set<string>();
  for (const start of parts) {
    const active = new Set<string>();
    let current = start;
    while (!complete.has(current.id)) {
      const path = "/construction/parts/" + current.id;
      if (active.has(current.id)) invalid(path, "Cyclic part hierarchy");
      active.add(current.id);
      parseSymbol(current.type, path + "/type");
      checkPose(current.pose, path + "/pose");
      if (current.parent === undefined) break;
      const parent = index.get(current.parent);
      if (parent === undefined) invalid(path + "/parent", "Unknown parent part");
      current = parent;
    }
    for (const id of active) complete.add(id);
  }
  return index;
}

/** @param colliders - Explicit contact/trigger policies. @param body - Mechanical recipe. @param parts - Known part keys. */
function checkCollision(
  colliders: readonly ColliderRecipe[],
  body: BodyRecipe,
  parts: ReadonlyMap<string, AssetPart>,
): void {
  indexIds(colliders, "/construction/colliders");
  choice(body.kind, ["static", "kinematic", "dynamic"], "/construction/body/kind");
  if (body.kind === "dynamic") {
    positive(body.mass, "/construction/body/mass");
    vector(body.centre, "/construction/body/centre");
    if (!colliders.some((collider) => collider.response === "solid"))
      invalid("/construction/body", "Dynamic bodies require an explicit solid shape");
  }
  for (const item of colliders) {
    const path = "/construction/colliders/" + item.id;
    if (!parts.has(item.part)) invalid(path, "Collider has no owning part");
    choice(item.response, ["solid", "trigger", "none"], path + "/response");
    if (item.response === "none") {
      parseSymbol(item.reason, path + "/reason");
      continue;
    }
    checkPose(item.pose, path + "/pose");
    const shape = item.shape;
    choice(shape.kind, ["box", "sphere", "capsule", "mesh"], path + "/shape/kind");
    switch (shape.kind) {
      case "box":
        vector(shape.size, path + "/size");
        for (const dimension of shape.size) positive(dimension, path + "/size");
        break;
      case "sphere":
        positive(shape.radius, path + "/radius");
        break;
      case "capsule":
        positive(shape.radius, path + "/radius");
        positive(shape.segmentLength, path + "/segmentLength");
        break;
      case "mesh":
        // The static mesh recipe has its own resource pin, so changing
        // render LOD cannot replace collision under an occupied support.
        if (body.kind !== "static") invalid(path, "Concave mesh collision requires a static body");
        checkDigest(shape.digest, path + "/digest");
        break;
    }
  }
}

/**
 * @param policy - Explicit fracture capability of this asset.
 * @param supports - Known load-bearing port keys.
 * @param parts - Prepared semantic part index.
 * @param slots - Resolved cap material slot index.
 * @param body - Whole-body mass and mode.
 * @param maxRecords - Upper work budget for all piece references.
 */
function checkFracture(
  policy: FracturePolicy,
  supports: readonly SupportPort[],
  parts: ReadonlyMap<string, AssetPart>,
  slots: ReadonlyMap<string, SurfaceSlot>,
  body: BodyRecipe,
  maxRecords: number,
): void {
  if (policy.kind === "none") {
    parseSymbol(policy.reason, "/construction/fracture/reason");
    return;
  }
  checkDigest(policy.recipe, "/construction/fracture/recipe");
  if (policy.kind === "whole") return;
  const pieces = indexIds(policy.pieces, "/construction/fracture/pieces");
  indexIds(policy.bonds, "/construction/fracture/bonds");
  const support = indexIds(supports, "/construction/supports");
  const coverage = new Set<string>();
  let mass = 0;
  let work = 0;
  for (const piece of policy.pieces) {
    const path = "/construction/fracture/pieces/" + piece.id;
    work += piece.parts.length + piece.supports.length;
    if (work > maxRecords) budget(path, "Fracture reference work exceeds budget");
    positive(piece.mass, path + "/mass");
    mass += piece.mass;
    if (piece.parts.length === 0) invalid(path, "Fracture piece has no semantic coverage");
    refs(piece.supports, support, path + "/supports");
    refs(piece.parts, parts, path + "/parts");
    for (const part of piece.parts) {
      if (coverage.has(part)) invalid(path, "Semantic part belongs to multiple pieces");
      coverage.add(part);
    }
  }
  if (pieces.size === 0 || coverage.size !== parts.size)
    invalid("/construction/fracture", "Incomplete local fracture coverage");
  if (
    !Number.isFinite(mass) ||
    (body.kind === "dynamic" && Math.abs(mass - body.mass) > body.mass * 1e-8)
  )
    invalid("/construction/fracture", "Piece masses do not conserve body mass");
  for (const link of policy.bonds) {
    const path = "/construction/fracture/bonds/" + link.id;
    // Repeated piece keys are rejected by refs. A malformed edge with a third
    // end would be interpreted differently by traversal and collision.
    if (!tuple(link.pieces, 2)) invalid(path + "/pieces", "Expected two fracture bond endpoints");
    refs(link.pieces, pieces, path + "/pieces");
    if (!slots.has(link.cap)) invalid(path, "Missing fracture cap slot");
    positive(link.resistance, path + "/resistance");
  }
}
