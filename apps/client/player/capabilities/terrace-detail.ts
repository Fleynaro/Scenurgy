import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { validatePreparedAsset } from "@scenurgy/asset-sdk";
import { canonicalHash } from "@scenurgy/contracts";
import { sealMeshLayer } from "@scenurgy/generation";
import type { restoreCirculation } from "@scenurgy/settlement-pack/specialists/circulation";
import type { WorldJournal } from "@scenurgy/world";
import { latticeVertices } from "../../rendering/static-surfaces/lattice";
import { readSurface } from "../../rendering/static-surfaces/upload";
import { leaseSheet } from "../sheet-residency";
import type { SheetObservation } from "../sheet-residency";

type District = NonNullable<Awaited<ReturnType<typeof restoreCirculation>>>;

/** @param journal - Active World root. @param district - Actual cold read, never a menu request.
 * @param scene - Existing presentation and optional native controller, in the same local frame.
 * @param signal - Owning attempt's lifetime. @param observe - Optional preparation telemetry.
 * @returns A scoped visual lease only for a single unambiguous, sealed cell body.
 * An unsupported sheet stays at its original level. A false match fails closed. */
export async function installTerraceDetail(
  journal: WorldJournal,
  district: District,
  scene: Scene,
  signal: AbortSignal,
  observe?: SheetObservation,
) {
  const head = journal.head();
  const cuts = district.parts.filter((p) => p.physical.run?.cut);
  const body = cuts[0],
    owner = body?.offer.owner;
  if (cuts.length !== 1 || !owner || !body.physical.mesh || !body.physical.run?.cut) return;
  const { mesh, frame } = body.physical,
    { originMm, size, cellMm } = body.physical.run.cut.field,
    grid = { originMm: [...originMm] as const, size: [...size] as const, cellMm };
  const asset = journal.read().asset(owner);
  if (
    !asset ||
    asset.frame !== frame ||
    mesh.frame !== frame ||
    head.revision !== district.revision ||
    asset.recipe.recipeVersion !== 2 ||
    asset.recipe.provider !== body.offer.provider
  )
    return;
  const scope = validatePreparedAsset(asset.recipe).construction,
    part = scope.parts[0],
    slot = mesh.geometry.surfaces[0];
  // The retained current version has one body and a sealed triplanar range.
  // A UV seam, mixed material or articulated body needs its own projection.
  if (
    !part ||
    scope.parts.length !== 1 ||
    scope.body.kind !== "static" ||
    mesh.geometry.mapping.kind !== "triplanar" ||
    mesh.geometry.surfaces.length !== 1 ||
    !slot ||
    slot.firstIndex !== 0 ||
    slot.indexCount !== mesh.geometry.indices.length
  )
    return;
  const id = owner + "/" + slot.slot;
  const hits = scene.meshes.filter((m) => m.name === id);
  const target = hits[0];
  if (
    hits.length !== 1 ||
    !(target instanceof Mesh) ||
    !target.computeWorldMatrix(true).isIdentity()
  )
    return;
  const materialBinding = target.material,
    upload = target.geometry,
    original = readSurface(target);
  if (!materialBinding || !upload) return;
  latticeVertices(grid, original);
  // Copy before hashing. Rebuild the exact historical envelope using the
  // actual uploaded colour-mesh buffers as candidates. Its independent
  // witness includes the complete material partition, render and contact.
  const source = {
    positions: original.positions.slice(),
    normals: original.normals.slice(),
    indices: original.indices.slice(),
  };
  const stored = asset.recipe.construction;
  const material = await sealMeshLayer({ ...mesh, geometry: { ...mesh.geometry, ...source } });
  if (
    typeof stored !== "object" ||
    !("geometry" in stored) ||
    stored.geometry !== (await canonicalHash({ terrain: district.terrain.samplerDigest, material }))
  )
    throw Error("Unsealed terrace display");
  const pin = await canonicalHash({
    world: head.world,
    timeline: head.timeline,
    revision: head.revision,
    catalog: head.catalog,
    epoch: head.writerEpoch,
    owner,
    frame,
    part: part.id,
    slot: slot.slot,
    grid,
    recipe: asset.recipe.digest,
    display: stored.geometry,
  });
  const current = () =>
    !signal.aborted &&
    journal.head() === head &&
    target.name === id &&
    target.material === materialBinding;
  if (!current() || target.geometry !== upload) return;
  return leaseSheet(target, { owner, frame, pin, grid, source, current }, signal, observe);
}
