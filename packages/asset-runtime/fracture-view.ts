import {
  composePoses,
  rotateVector,
  sealAssetRecipe,
  validateAssetBounds,
  validateBuiltAsset,
  type AssetBounds,
  type AssetOperation,
  type AssetPart,
  type BuildRequest,
  type BuiltAsset,
  type GeometryBatch,
  type LocalPose,
  type PreparedAsset,
  type ProviderControl,
  type ProviderResult,
} from "@scenurgy/asset-sdk";
import { ContractFault, parseSymbol, type LocalId, type Vec3 } from "@scenurgy/contracts";
import { prepareFlatFracture, type FlatFractureInput } from "./fracture";
import {
  buriedFaces,
  closedFaceHull,
  relabelBuriedFaces,
  type BuriedFaceHull,
} from "./fracture-faces";

const identity: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
const projectionId = parseSymbol("runtime:joineryFragmentProjection", "");
const noFracture = parseSymbol("runtime:projectionOnly", "");

/** Only translations of unanchored stock in the already resolved asset frame. */
export interface JoineryFractureRequest {
  /** Cohesive validated snapshot/pin/target read; the effect has NOT been published. */
  readonly effect: FlatFractureInput;
  /** Each entry names the least piece key of one verified island. Omitted islands stay put. */
  readonly move: readonly { readonly firstPiece: LocalId; readonly offset: Vec3 }[];
  /** Nonzero open rectangular volume required after the proposed split, in asset-local metres.
   * This tests just this asset's complete solid coverage, not the surrounding World. */
  readonly aperture: AssetBounds;
}

/** A renderer/optics-compatible scratch view and the unchanged SDK box recipes of one island. */
export interface JoineryFragment {
  /** Exact source-piece membership, sorted and never used to mint a World identity. */
  readonly pieces: readonly LocalId[];
  /** Translation of this whole island in the accepted local frame. */
  readonly offset: Vec3;
  /** Projection-only envelope: not an installed provider and never saved as the original asset. */
  readonly prepared: PreparedAsset;
  /** Owned partition of the independently checked original buffers. */
  readonly built: BuiltAsset;
}

/** Read-only static joinery proof. Exposure, clearance and fragment staging are distinct from activation. */
export interface JoineryFractureView {
  /** Fingerprint of the original, retained installed recipe. */
  readonly source: string;
  /** Locally separated scratch views; no bodies, events or public routing changes. */
  readonly fragments: readonly JoineryFragment[];
  /** Exact source index offsets relabelled from their original finish. At most one cap per triangle. */
  readonly caps: readonly {
    readonly bond: LocalId;
    readonly part: LocalId;
    readonly batch: LocalId;
    readonly slot: LocalId;
    readonly firstIndices: readonly number[];
  }[];
  /** Upper reservation spent from the invoking work envelope. Not a physical performance measurement. */
  readonly work: number;
}

type ViewResult = Extract<ProviderResult<JoineryFractureView>, { kind: "Witness" | "Unknown" }>;
type SolidBox = AssetBounds;

/** @param message - Detached proposal failure. @returns Never. */
function invalid(message: string): never {
  throw new ContractFault("InvalidRequirement", "/fractureView", message);
}

/** @param a - Minimum/maximum interval of the first enclosure. @param b - Second enclosure.
 * @returns Whether their conservative closures intersect, including contact. */
const touches = (a: AssetBounds, b: AssetBounds): boolean =>
  ([0, 1, 2] as const).every((j) => a.min[j] <= b.max[j] && b.min[j] <= a.max[j]);

/** @param value - Detached move sequence. @returns Existence of a real list without erasing typed rows. */
function isList(value: unknown): boolean {
  return Array.isArray(value);
}

/** @param value - Raw candidate offset. @returns Whether it contains exactly three bounded metre axes. */
function validOffset(value: unknown): value is Vec3 {
  if (!Array.isArray(value)) return false;
  const axes: readonly unknown[] = value;
  return (
    axes.length === 3 &&
    axes.every((v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 32)
  );
}

/** @param control - Owning coordinator signal. @returns The current cancellation state, re-read after awaits. */
function cancelled(control: ProviderControl): boolean {
  return control.signal.aborted;
}

/** @param move - Detached change list. @returns Immutable bounded values independent of lease awaits. */
function captureOffsets(move: JoineryFractureRequest["move"]): ReadonlyMap<LocalId, Vec3> {
  if (!isList(move) || move.length > 32) invalid("Unbounded translation list");
  const delta = new Map<LocalId, Vec3>();
  for (const { firstPiece, offset } of move) {
    if (delta.has(firstPiece) || !validOffset(offset))
      invalid("Duplicate or out-of-range island translation");
    delta.set(firstPiece, [offset[0], offset[1], offset[2]]);
  }
  return delta;
}

/** @param mesh - Authoritative emitted stock. @param native - Authored box in original asset coordinates.
 * @param size - Full collider extents. @returns Whether the collider encloses every actual emitted
 * point; a visual obstruction may not lie outside the solid exclusions used for the aperture proof. */
function insideNativeBox(mesh: GeometryBatch, native: LocalPose, size: Vec3): boolean {
  const [px, py, pz] = native.position;
  const [qx, qy, qz, w] = native.rotation;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const point = rotateVector(
      [
        (mesh.positions[i] ?? NaN) - px,
        (mesh.positions[i + 1] ?? NaN) - py,
        (mesh.positions[i + 2] ?? NaN) - pz,
      ],
      [-qx, -qy, -qz, w],
    );
    if (!point.every((axis, j) => Math.abs(axis) <= (size[j] ?? NaN) / 2 + 1e-6)) return false;
  }
  return true;
}

/** @param pose - Resolved SDK collider pose in asset-local metres. @param [x,y,z] - Full box sizes.
 * @returns Conservative AABB enclosing the actual oriented box. */
function box(pose: LocalPose, [x, y, z]: Vec3): SolidBox {
  const axes = [
    rotateVector([x / 2, 0, 0], pose.rotation),
    rotateVector([0, y / 2, 0], pose.rotation),
    rotateVector([0, 0, z / 2], pose.rotation),
  ];
  const radius = (axis: 0 | 1 | 2) => axes.reduce((r, v) => r + Math.abs(v[axis]), 0) + 1e-6;
  const [a, b, c] = pose.position;
  const [rx, ry, rz] = [radius(0), radius(1), radius(2)];
  return { min: [a - rx, b - ry, c - rz], max: [a + rx, b + ry, c + rz] };
}

/** @param parts - The authoritative SDK hierarchy. @returns Same part keys, flattened to source asset coordinates.
 * This is necessary when a semantic parent ends up in a different mechanical island. */
function flatten(parts: readonly AssetPart[]): ReadonlyMap<LocalId, AssetPart> {
  const indexed = new Map(parts.map((p) => [p.id, p]));
  const flat = new Map<LocalId, AssetPart>();
  for (const part of parts) {
    const queue: AssetPart[] = [];
    let at: LocalId | undefined = part.id;
    while (at !== undefined && !flat.has(at)) {
      const next = indexed.get(at);
      if (next === undefined) throw new Error("Checked source part lost its parent");
      queue.push(next);
      at = next.parent;
    }
    let pose = (at === undefined ? undefined : flat.get(at)?.pose) ?? identity;
    for (const child of queue.reverse()) {
      pose = composePoses(pose, child.pose);
      flat.set(child.id, { id: child.id, type: child.type, pose });
    }
  }
  return flat;
}

/**
 * Rematerialize actual installed SDK stock, separately from a worker's claimed cap bytes or
 * support. The caller must use the captured writer's exact binding and current physical
 * support observations. It may accept a physical prerequisite only on Witness, then run
 * its own F11/tick/coverage checks. No damage issuer, world mutation, mesh boolean,
 * new surface, arbitrary fragment motion or collider installation is performed here.
 * @param source - Exact installed operation authorized to reproduce the reference asset.
 * @param build - Retained canonical recipe, job/fences and shared worker budget. Level must be zero.
 * @param request - Proposed free translations and explicit whole aperture, after resolved wear.
 * @param control - Owning session signal and diagnostics.
 * @returns Physically separated view or a classified Unknown without partial results.
 */
export async function projectJoineryFracture(
  source: Pick<AssetOperation, "build">,
  build: BuildRequest<PreparedAsset>,
  request: JoineryFractureRequest,
  control: ProviderControl,
): Promise<ViewResult> {
  if (cancelled(control)) return { kind: "Unknown", reason: "Cancelled" };
  if (build.level !== 0) return { kind: "Unknown", reason: "Unsupported" };
  validateAssetBounds(request.aperture, "/fractureView/aperture");
  const aperture: AssetBounds = {
    min: [...request.aperture.min],
    max: [...request.aperture.max],
  };
  if (aperture.min.some((x, i) => x === aperture.max[i]))
    invalid("Aperture must have positive extent on all three axes");
  const translations = captureOffsets(request.move);
  const prepared = build.prepared;
  const draft = await prepareFlatFracture(prepared, request.effect, build.budget, control);
  if (draft.kind !== "Witness") return draft;
  const { islands, brokenBonds } = draft.value;
  const c = prepared.construction;
  const graph = c.fracture;
  // This is a deliberately small whole-stock projection of independent rigid members.
  // Never approximate a mesh/trigger collider or a compound stock cut as a closed box.
  if (
    graph.kind !== "local" ||
    islands.length < 2 ||
    islands.length > 32 ||
    graph.pieces.length > 128 ||
    graph.pieces.some((piece) => piece.parts.length !== 1)
  )
    return { kind: "Unknown", reason: "Unsupported" };

  let work = draft.value.work;
  /** @param cost - Deterministic checked record/plane work before allocating or visiting it. */
  function spend(cost: number): void {
    work += cost;
    if (work > build.budget.work)
      throw new ContractFault(
        "BudgetExceeded",
        "/fractureView/work",
        "Fragment work allowance exhausted",
      );
  }
  try {
    const sourceBudget = {
      work: c.parts.length * 4 + c.colliders.length * 2,
      triangles: Math.min(12000, build.budget.triangles),
      bytes: Math.min(4 * 1024 * 1024, build.budget.bytes),
    };
    spend(sourceBudget.work);
    // Admit the finite source profile before the trusted provider allocates reference buffers.
    const original = await source.build({ ...build, budget: sourceBudget }, control);
    if (original.kind !== "Witness")
      return {
        kind: "Unknown",
        reason: original.kind === "Unknown" ? original.reason : "IncompleteContext",
      };
    const raw = original.value;
    if (raw.level !== 0) return { kind: "Unknown", reason: "IncompleteContext" };
    spend(raw.geometry.length);
    const report = validateBuiltAsset(prepared, raw, {
      maxTriangles: sourceBudget.triangles,
      maxBytes: sourceBudget.bytes,
    });
    spend(report.triangles * 3);
    const flat = flatten(c.parts);
    const slots = new Map(c.slots.map((slot) => [slot.id, slot]));
    const uniqueBatch = new Map<LocalId, GeometryBatch>();
    for (const batch of raw.geometry) {
      const first = batch.surfaces[0];
      const part = first === undefined ? undefined : slots.get(first.slot)?.part;
      if (
        !part ||
        uniqueBatch.has(part) ||
        batch.surfaces.some((range) => slots.get(range.slot)?.part !== part)
      )
        return { kind: "Unknown", reason: "Unsupported" };
      uniqueBatch.set(part, batch);
    }
    const firstKeys = new Set(islands.flatMap((island) => island.pieces.slice(0, 1)));
    for (const leader of translations.keys())
      if (!firstKeys.has(leader)) invalid("Unknown island translation");

    const pieceIsland = new Map<LocalId, number>();
    const partIsland = new Map<LocalId, number>();
    const displaced: Vec3[] = [];
    for (const [i, island] of islands.entries()) {
      const first = island.pieces[0];
      if (first === undefined) throw new Error("Checked island has no first piece");
      const offset = translations.get(first) ?? identity.position;
      if (island.fixedSupports.length > 0 && offset.some((axis) => axis !== 0))
        return { kind: "Unknown", reason: "IncompleteContext" };
      displaced.push(offset);
      for (const piece of island.pieces) pieceIsland.set(piece, i);
      for (const part of island.parts) partIsland.set(part, i);
    }

    const solids = new Set<LocalId>();
    const physical: { readonly island: number; readonly aabb: SolidBox }[] = [];
    for (const collider of c.colliders) {
      if (collider.response === "none") continue;
      const part = flat.get(collider.part),
        index = partIsland.get(collider.part);
      if (
        collider.response !== "solid" ||
        collider.shape.kind !== "box" ||
        !part ||
        index === undefined ||
        solids.has(collider.part)
      )
        return { kind: "Unknown", reason: "Unsupported" };
      const native = composePoses(part.pose, collider.pose);
      const actual = uniqueBatch.get(collider.part);
      if (!actual) return { kind: "Unknown", reason: "IncompleteContext" };
      spend(actual.positions.length);
      if (!insideNativeBox(actual, native, collider.shape.size))
        return { kind: "Unknown", reason: "IncompleteContext" };
      solids.add(collider.part);
      const offset = displaced[index];
      if (!offset) throw new Error("Checked fracture island lost its offset");
      const aabb = box(
        composePoses({ ...identity, position: offset }, native),
        collider.shape.size,
      );
      // Check every actual solid of the fragmented construction, not one sight ray.
      if (touches(aabb, aperture)) return { kind: "Unknown", reason: "IncompleteContext" };
      physical.push({ island: index, aabb });
    }
    if (physical.length !== c.parts.length || uniqueBatch.size !== c.parts.length)
      return { kind: "Unknown", reason: "IncompleteContext" };
    spend((physical.length * (physical.length - 1)) / 2);
    for (const [i, a] of physical.entries())
      for (let j = i + 1; j < physical.length; j++) {
        const b = physical[j];
        if (b && a.island !== b.island && touches(a.aabb, b.aabb))
          return { kind: "Unknown", reason: "IncompleteContext" };
      }

    const pieces = new Map(graph.pieces.map((piece) => [piece.id, piece.parts[0]]));
    const hulls = new Map<LocalId, BuriedFaceHull>();
    const remapped = new Map<LocalId, Map<number, LocalId>>();
    const caps: JoineryFractureView["caps"][number][] = [];
    for (const link of brokenBonds) {
      const [a, b] = link.pieces;
      if (pieceIsland.get(a) === pieceIsland.get(b)) continue; // Broken joint is still internal.
      const first = pieces.get(a),
        second = pieces.get(b);
      const cap = slots.get(link.cap);
      if (!cap || cap.optical.kind !== "opaque" || (cap.part !== first && cap.part !== second))
        return { kind: "Unknown", reason: "Unsupported" };
      const other = cap.part === first ? second : first;
      const sourceBatch = uniqueBatch.get(cap.part);
      if (
        other === undefined ||
        !sourceBatch ||
        sourceBatch.surfaces.some(
          (s) => s.slot === cap.id || slots.get(s.slot)?.optical.kind !== "opaque",
        )
      )
        return { kind: "Unknown", reason: "Unsupported" };
      // Surface burial must be checked against actual native triangles, not the
      // (usually larger) visible/collider bounds provided by a descriptor.
      let hull = hulls.get(other);
      if (!hull) {
        const mate = uniqueBatch.get(other);
        if (!mate || mate.surfaces.some((s) => slots.get(s.slot)?.optical.kind !== "opaque"))
          return { kind: "Unknown", reason: "IncompleteContext" };
        hull = closedFaceHull(mate, spend);
        if (!hull) return { kind: "Unknown", reason: "IncompleteContext" };
        hulls.set(other, hull);
      }
      const indices = buriedFaces(sourceBatch, hull, spend);
      const proposed = remapped.get(sourceBatch.id) ?? new Map<number, LocalId>();
      if (indices.length === 0 || indices.some((i) => proposed.has(i)))
        return { kind: "Unknown", reason: "IncompleteContext" };
      for (const i of indices) proposed.set(i, cap.id);
      remapped.set(sourceBatch.id, proposed);
      caps.push({
        bond: link.id,
        part: cap.part,
        batch: sourceBatch.id,
        slot: cap.id,
        firstIndices: indices,
      });
    }
    if (caps.length === 0) return { kind: "Unknown", reason: "IncompleteContext" };

    const fragments: JoineryFragment[] = [];
    for (const [i, island] of islands.entries()) {
      if (cancelled(control)) return { kind: "Unknown", reason: "Cancelled" };
      spend(island.parts.length + c.slots.length + c.colliders.length);
      const parts = island.parts.map((id) => flat.get(id)).filter((p) => p !== undefined);
      const owned = new Set(island.parts);
      const view = await sealAssetRecipe({
        provider: projectionId,
        packageDigest: prepared.packageDigest,
        catalog: prepared.catalog,
        dependencyFingerprint: prepared.dependencyFingerprint,
        recipeVersion: 1,
        source: prepared.digest,
        pieceSignature: island.pieces,
        construction: {
          schemaVersion: 1,
          bounds: c.bounds,
          accuracy: "conservative",
          parts,
          slots: c.slots.filter((p) => owned.has(p.part)),
          attachments: [],
          supports: [],
          colliders: c.colliders.filter((collider) => owned.has(collider.part)),
          body: { kind: "static" },
          fracture: { kind: "none", reason: noFracture },
          lods: [
            {
              level: 0,
              deviation: 0,
              maxTriangles: report.triangles,
              maxBytes: report.bytes,
              exactParts: island.parts,
              ports: [],
            },
          ],
        },
      });
      const geometry = island.parts.flatMap((id) => {
        const mesh = uniqueBatch.get(id);
        if (!mesh) return [];
        const newSlots = remapped.get(mesh.id);
        return [newSlots ? relabelBuriedFaces(mesh, newSlots) : mesh];
      });
      const offset = displaced[i];
      if (!offset) throw new Error("Checked island lost its rigid translation");
      const built = { schemaVersion: 1, level: 0, recipe: view.digest, geometry } as const;
      // Only partition or relabel original pinned data. Keep inputs suitable
      // for ordinary optics and physics rather than a special fragment shader.
      validateBuiltAsset(view, built);
      fragments.push({ pieces: island.pieces, offset, prepared: view, built });
    }
    if (cancelled(control)) return { kind: "Unknown", reason: "Cancelled" };
    return { kind: "Witness", value: { source: prepared.digest, caps, fragments, work } };
  } catch (error) {
    if (cancelled(control)) return { kind: "Unknown", reason: "Cancelled" };
    if (error instanceof ContractFault && error.code === "BudgetExceeded")
      return { kind: "Unknown", reason: "BudgetExceeded" };
    throw error;
  }
}
