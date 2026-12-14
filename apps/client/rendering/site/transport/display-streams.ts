import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Material } from "@babylonjs/core/Materials/material";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Cell, SiteBatch } from "@scenurgy/settlement-pack";
import { fingerprint } from "../display-hash";
import { hiddenSections } from "../signed-sections";

/** @param draw - One already charged, complete worker batch.
 * @returns Owned arrays and bounded metadata. A hidden mesh must not be
 * able to change the enabled survey through shared Babylon CPU storage. */
export function copyDraw(draw: SiteBatch): SiteBatch {
  return Object.freeze({
    material: draw.material,
    positions: draw.positions.slice(),
    normals: draw.normals.slice(),
    colors: draw.colors.slice(),
    indices: draw.indices.slice(),
    parts: Object.freeze(
      draw.parts.map(({ owner, part, firstFace, faceCount }) =>
        Object.freeze({ owner, part, firstFace, faceCount }),
      ),
    ),
  });
}

/** @param a - Potentially exposed stream. @param b - Private source.
 * @returns Byte equality, including signed zero. No new backing buffers. */
function equal(a: ArrayBufferView, b: ArrayBufferView) {
  if (
    a.constructor !== b.constructor ||
    !(a.buffer instanceof ArrayBuffer) ||
    a.buffer.byteLength !== a.byteLength ||
    a.byteLength !== b.byteLength
  )
    return false;
  const x = new Uint8Array(a.buffer),
    y = new Uint8Array(b.buffer);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
}

/** @param a - Visible or staged draw. @param b - Exact reference.
 * @returns Identical ordered labels, offsets, corner and optical streams. */
export function sameDraw(a: SiteBatch, b: SiteBatch) {
  return (
    a.material === b.material &&
    a.parts.length === b.parts.length &&
    a.parts.every((p, i) => {
      const r = b.parts[i];
      return (
        r &&
        p.owner === r.owner &&
        p.part === r.part &&
        p.firstFace === r.firstFace &&
        p.faceCount === r.faceCount
      );
    }) &&
    equal(a.positions, b.positions) &&
    equal(a.normals, b.normals) &&
    equal(a.colors, b.colors) &&
    equal(a.indices, b.indices)
  );
}

/** @param source - Prepaid set within one page. @param witness - Digest
 * rebuilt independently from the pinned journal and exact installed stock.
 * @returns A synchronous byte check. Hash only a private copy so async
 * digest work cannot bless bytes substituted during its final await. */
export async function displayCheck(source: readonly SiteBatch[], witness: string) {
  const batches = source.map(copyDraw);
  if ((await fingerprint({ batches })) !== witness) throw Error("Unverified road optical streams");
  return (actual: readonly SiteBatch[]) =>
    actual.length === batches.length &&
    batches.every((r, i) => {
      const b = actual[i];
      return b && sameDraw(b, r);
    });
}

/** @param mesh - Actual Babylon holder. @param batch - The uncollapsed input.
 * @param cut - Expected independently prepared finite-section replacement.
 * @returns Whether only the designated exterior triangle slots collapsed.
 * Verify the index copy itself, not just its weak identity receipt. */
function indexMatch(mesh: Mesh, batch: SiteBatch, cut: boolean) {
  const indices = mesh.getIndices();
  if (!cut) return indices === batch.indices;
  const mask = hiddenSections(mesh, batch);
  if (!mask || !indices || indices.length !== batch.indices.length) return false;
  for (const part of batch.parts) {
    const removed = mask(part);
    for (let i = part.firstFace * 3, end = i + part.faceCount * 3; i < end; i++)
      if (indices[i] !== (removed ? 0 : batch.indices[i])) return false;
  }
  return true;
}

/** Exact scene borrow, not a semantic owner or license to enable a mesh. */
export interface DisplayRow {
  readonly mesh: Mesh;
  readonly batch: SiteBatch;
  readonly finish: PBRMaterial;
}

/** @param row - Specific upload. @param scene - Prior display scene.
 * @param enabled - Only the old survey is visible. @param offset - The sole
 * permitted horizontal translation in metres. @param cut - Standby earth.
 * @returns Complete bound buffers in the expected frame and one draw range.
 * This is not a shader compile, a submitted frame or GPU pixel evidence. */
export function applied(
  row: DisplayRow,
  scene: Scene,
  enabled: boolean,
  offset: Cell,
  cut = false,
) {
  const { mesh, batch, finish } = row;
  if (
    mesh.isDisposed() ||
    mesh.getScene() !== scene ||
    mesh.parent ||
    mesh.isEnabled() !== enabled ||
    !mesh.isVisible ||
    mesh.visibility !== 1 ||
    mesh.material !== finish ||
    finish.getScene() !== scene ||
    !scene.materials.includes(finish) ||
    ((batch.material === "earth" || batch.material === "stone" || batch.material === "metal") &&
      (finish.alpha !== 1 || finish.needAlphaBlending())) ||
    !mesh.useVertexColors ||
    mesh.hasVertexAlpha ||
    mesh.sideOrientation !== Material.CounterClockWiseSideOrientation ||
    !mesh.isWorldMatrixFrozen ||
    // A frozen matrix can conceal local edits until the next rebase.
    mesh.rotationQuaternion !== null ||
    mesh.rotation.lengthSquared() !== 0 ||
    !mesh.scaling.equalsToFloats(1, 1, 1) ||
    mesh.isUsingPivotMatrix() ||
    mesh.position.x !== offset[0] ||
    mesh.position.y !== 0 ||
    mesh.position.z !== offset[1] ||
    mesh.subMeshes.length !== 1 ||
    mesh.subMeshes[0]?.indexStart !== 0 ||
    mesh.subMeshes[0].indexCount !== batch.indices.length ||
    mesh.getVerticesData("position") !== batch.positions ||
    mesh.getVerticesData("normal") !== batch.normals ||
    mesh.getVerticesData("color") !== batch.colors ||
    !indexMatch(mesh, batch, cut)
  )
    return false;
  const m = mesh.getWorldMatrix().m;
  for (let i = 0; i < 16; i++) {
    const v = i === 12 ? offset[0] : i === 14 ? offset[1] : i % 5 === 0 ? 1 : 0;
    if (m[i] !== v) return false;
  }
  return true;
}
