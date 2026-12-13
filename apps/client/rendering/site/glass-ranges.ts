import { MultiMaterial } from "@babylonjs/core/Materials/multiMaterial";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { SubMesh } from "@babylonjs/core/Meshes/subMesh";
import { siteOwnerLimit, siteRangeBehavior, type SiteBatch } from "@scenurgy/settlement-pack";

// Reserve one insertion and one return to glazing per possible owner. The
// policy is a survey-wide ceiling, not an assumption about any provider.
const reserve = 2 * siteOwnerLimit;
type Span = { readonly first: number; readonly opaque: boolean };

// This is a receipt for the smaller, already bounded upload plan. Do not
// rescan potentially thousands of terminal face runs at every origin shift
// or let another (identically named) mesh inherit an opaque finish.
const mounted = new WeakMap<
  AbstractMesh,
  {
    readonly source: SiteBatch;
    readonly spans: readonly Span[];
    readonly glazing: PBRMaterial;
    readonly coating: PBRMaterial;
  }
>();

/** @param mesh - Existing live display participant.
 * @param batch - Same retained draw as the original glass upload.
 * @returns Number of opaque depth submissions. Zero for ordinary glass;
 * undefined for a previously coated carrier whose routing changed. */
export function glassDepthDraws(
  mesh: AbstractMesh,
  batch: Pick<SiteBatch, "material" | "parts">,
): number | undefined {
  const proof = mounted.get(mesh);
  if (!proof) return 0;
  const { source, spans, coating, glazing } = proof;
  if (
    source !== batch ||
    mesh.getIndices() !== source.indices ||
    mesh.subMeshes.length !== spans.length
  )
    return;
  let count = 0;
  for (const [i, span] of spans.entries()) {
    const section = mesh.subMeshes[i];
    const end = spans[i + 1]?.first ?? source.indices.length;
    const expected = span.opaque ? coating : glazing;
    if (
      !section ||
      section.indexStart !== span.first ||
      section.indexCount !== end - span.first ||
      section.getMaterial() !== expected ||
      expected.needAlphaBlendingForMesh(mesh) === span.opaque
    )
      return;
    if (span.opaque) count++;
  }
  return count;
}

/** Set only Site's categorical glass presentation. SDK transmission does
 * not specify raster opacity. Keep the existing blend on transmissive and
 * unenrolled glazing, even when the producer's gallery uses another shader.
 * @param material - Fresh Scene-owned PBR material. @param opaque - Solid optical coating. */
export function glassCoverage(material: PBRMaterial, opaque: boolean) {
  material.alpha = opaque ? 1 : 0.68;
  material.transparencyMode = opaque
    ? PBRMaterial.PBRMATERIAL_OPAQUE
    : PBRMaterial.PBRMATERIAL_ALPHABLEND;
}

/** Preflight the original survey before creating an Engine. Coalesce
 * consecutive ranges in place; sorting face IDs into two lists would
 * silently change Babylon picking and the host's semantic owner map.
 * @param batches - One recovered stock detail, before any raster adapter.
 * @param allowance - Optionally tighter extra subdraw budget.
 * @returns An upload-only plan, never a new resident or collision mesh. */
export function retainedGlass(batches: readonly SiteBatch[], allowance = reserve) {
  if (!Number.isSafeInteger(allowance) || allowance < 0 || allowance > reserve)
    throw RangeError("Invalid glass draw allowance");
  let extra = 0;
  const plans = new Map<SiteBatch, Span[]>();
  for (const batch of batches) {
    if (batch.material !== "glass") continue;
    const spans: Span[] = [];
    for (const run of batch.parts) {
      const opaque = siteRangeBehavior(batch, run).opaque;
      if (spans.at(-1)?.opaque === opaque) continue;
      if (spans.length && ++extra > allowance) throw RangeError("Site glass draw budget exceeded");
      spans.push({ first: 3 * run.firstFace, opaque });
    }
    if (spans.length > 1 || spans[0]?.opaque) plans.set(batch, spans);
  }

  let coating: PBRMaterial | undefined;
  let pair: MultiMaterial | undefined;
  /** @param source - Exact retained survey draw. @param mesh - Just-uploaded original geometry.
   * @param fresh - New Site glass variant with the same camera, shader and error hooks. */
  function apply(source: SiteBatch, mesh: Mesh, fresh: () => PBRMaterial) {
    const spans = plans.get(source);
    if (!spans) return;
    const glazing = mesh.material;
    const scene = mesh.getScene();
    if (!(glazing instanceof PBRMaterial) || mesh.getIndices() !== source.indices)
      throw Error("Mismatched glass carrier");
    if (!coating) {
      const finish = fresh();
      if (finish === glazing || finish.getScene() !== scene) throw Error("Shared glass finish");
      glassCoverage(finish, true);
      coating = finish;
    }
    if (coating.getScene() !== scene) throw Error("Foreign glass scene");
    if (spans.length === 1) {
      mesh.material = coating;
      mounted.set(mesh, { source, spans, glazing, coating });
      return;
    }
    if (!pair) {
      // The Scene disposes this wrapper once, *without* disposing its
      // children, then retires the two shared PBR materials separately.
      pair = new MultiMaterial("site-glass-coverage", scene);
      pair.subMaterials = [glazing, coating];
    }
    if (pair.subMaterials[0] !== glazing) throw Error("Changed glass material");
    mesh.releaseSubMeshes(true);
    mesh.material = pair;
    for (const [i, span] of spans.entries()) {
      const end = spans[i + 1]?.first ?? source.indices.length;
      // Native indexed bounds cover exactly this interval, not a copied
      // coordinate stream. Babylon reports the mesh-relative face ID.
      SubMesh.AddToMesh(
        span.opaque ? 1 : 0,
        0,
        mesh.getTotalVertices(),
        span.first,
        end - span.first,
        mesh,
      );
    }
    mounted.set(mesh, { source, spans, glazing, coating });
  }
  return { extra, apply };
}
