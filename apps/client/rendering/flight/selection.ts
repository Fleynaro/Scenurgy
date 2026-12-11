import type { PickingInfo } from "@babylonjs/core/Collisions/pickingInfo";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { CreateLineSystem } from "@babylonjs/core/Meshes/Builders/linesBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { SubMesh } from "@babylonjs/core/Meshes/subMesh";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Vec3 } from "@scenurgy/contracts";

/** A projection resolves the native hit to a read-only value and the geometry it describes. */
export interface FlightPick<T> {
  /** Semantic detail from this projection's currently displayed binding. */
  readonly value: T;
  /** Contiguous triangle index run in the picked GPU geometry, in indices (three per face). */
  readonly range?: { readonly firstIndex: number; readonly indexCount: number };
  /** Optional aggregate measured bounds in world metres, e.g. both mesh parts of one tree. */
  readonly bounds?: { readonly min: Vec3; readonly max: Vec3 };
}

/** Draw the twelve edges of a supplied multi-mesh object's world-space envelope.
 * @param scene - Current flight scene. @param min - Minimum corner. @param max - Maximum corner.
 * @param point - Actual surface intersection, when supplied by the native picker.
 * @returns One non-pickable line draw, owned by the selection. */
function outline(scene: Scene, min: Vec3, max: Vec3, point: Vector3 | null): AbstractMesh {
  const corners = (y: number) =>
    [
      new Vector3(min[0], y, min[2]),
      new Vector3(max[0], y, min[2]),
      new Vector3(max[0], y, max[2]),
      new Vector3(min[0], y, max[2]),
    ] as const;
  const low = corners(min[1]),
    high = corners(max[1]);
  const lines = [
    [...low, low[0]],
    [...high, high[0]],
  ];
  for (const i of [0, 1, 2, 3] as const) lines.push([low[i], high[i]]);
  const camera = scene.activeCamera;
  if (point && camera) {
    // From inside a large building all twelve edges can lie offscreen. Anchor a small diamond
    // to the actual intersection in the same draw, sized relative to its distance at selection.
    const radius = Math.max(camera.minZ, Vector3.Distance(camera.globalPosition, point)) * 0.007;
    const side = camera.getDirection(Vector3.Right()).scale(radius);
    const up = camera.getDirection(Vector3.Up()).scale(radius);
    const top = point.add(up);
    lines.push([top, point.add(side), point.subtract(up), point.subtract(side), top]);
  }
  const box = CreateLineSystem("flight selection bounds", { lines, useVertexAlpha: false }, scene);
  box.color = Color3.FromHexString("#39f4d4");
  box.isPickable = false;
  box.renderingGroupId = 1;
  return box;
}

/** Reuse the actual displayed buffers for a translucent tint of just the selected triangles.
 * A thin instance supplies an additional matrix between the prototype and its scene parent.
 * @param hit - Nearest accepted native hit, including its mesh-global face and instance index.
 * @param selection - Renderer-owned attribution and optional face range or world envelope.
 * @returns One disposable presentation mesh, or undefined if attribution disagrees with geometry. */
export function markFlightPick<T>(
  hit: PickingInfo,
  selection: FlightPick<T>,
): AbstractMesh | undefined {
  const source = hit.pickedMesh;
  if (!source || source.isDisposed()) return undefined;
  const scene = source.getScene();
  if (selection.bounds) {
    const { min, max } = selection.bounds;
    if (
      !([0, 1, 2] as const).every(
        (i) => Number.isFinite(min[i]) && Number.isFinite(max[i]) && min[i] <= max[i],
      )
    )
      return undefined;
    return outline(scene, min, max, hit.pickedPoint);
  }
  const count = source.getTotalIndices();
  const { range } = selection;
  if (
    range &&
    (!Number.isSafeInteger(range.firstIndex) ||
      !Number.isSafeInteger(range.indexCount) ||
      range.firstIndex < 0 ||
      range.indexCount <= 0 ||
      range.firstIndex % 3 !== 0 ||
      range.indexCount % 3 !== 0 ||
      range.firstIndex + range.indexCount > count ||
      hit.faceId * 3 < range.firstIndex ||
      hit.faceId * 3 >= range.firstIndex + range.indexCount)
  )
    return undefined;
  if (!(source instanceof Mesh) || !source.geometry || !count) {
    const { minimumWorld, maximumWorld } = source.getBoundingInfo().boundingBox;
    return outline(scene, minimumWorld.asArray(), maximumWorld.asArray(), hit.pickedPoint);
  }
  const instance =
    hit.thinInstanceIndex >= 0
      ? source.thinInstanceGetWorldMatrices()[hit.thinInstanceIndex]
      : undefined;
  if (hit.thinInstanceIndex >= 0 && !instance) return undefined;
  const overlay = new Mesh("flight selection surface", scene);
  source.geometry.applyToMesh(overlay);
  overlay.parent = source;
  if (instance) overlay.setPreTransformMatrix(instance);
  if (range) {
    overlay.releaseSubMeshes();
    // The source already owns certified bounds. Avoid scanning (or copying) a tile's indices on click.
    new SubMesh(
      0,
      0,
      source.getTotalVertices(),
      range.firstIndex,
      range.indexCount,
      overlay,
      overlay,
      false,
    ).setBoundingInfo(overlay.getBoundingInfo());
  }
  overlay.isPickable = false;
  overlay.useVertexColors = false;
  overlay.layerMask = source.layerMask;
  const tint = new StandardMaterial("flight selection tint", scene);
  tint.disableLighting = true;
  tint.emissiveColor = Color3.FromHexString("#39f4d4");
  tint.alpha = 0.5;
  tint.backFaceCulling = false;
  tint.disableDepthWrite = true;
  tint.zOffset = -2;
  tint.zOffsetUnits = -2;
  overlay.material = tint;
  overlay.onDisposeObservable.addOnce(() => {
    tint.dispose();
  });
  return overlay;
}
