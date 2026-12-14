import { Frustum } from "@babylonjs/core/Maths/math.frustum";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { SubMesh } from "@babylonjs/core/Meshes/subMesh";
import type { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Instance } from "@scenurgy/generation-pack";
import type { WindowLease } from "./residency";

export type WarmDraw = [Mesh, ShadowGenerator | undefined];

type Run = { batch: Mesh; firstIndex: number; indexCount: number };
type Candidate = {
  id: string;
  range: Run;
  meshes: Mesh[];
  distance: number;
  triangles: number;
  awaiting: number;
};

// One frontier cluster, not an extra resident page. Every hidden range
// costs at most one extra draw; none of the vertex/index arrays change.
const MAX_DRAWS = 48,
  MAX_TRIANGLES = 32000,
  MAX_BUILDINGS = 5;

/** Remove exactly one signed occurrence from a previously contiguous draw.
 * The borrowed page bound stays conservative, including during rollback.
 * Submeshes are draw ranges, not new meshes or copies of the horizon. */
function exclude({ batch, firstIndex, indexCount }: Run) {
  const end = firstIndex + indexCount;
  const draw = batch.subMeshes.find(
    (s) => s.indexStart <= firstIndex && s.indexStart + s.indexCount >= end,
  );
  if (!draw) return false;
  const stop = draw.indexStart + draw.indexCount;
  if (draw.indexStart === firstIndex && stop === end) {
    if (batch.subMeshes.length === 1) batch.setEnabled(false);
    else {
      // Babylon numbers draw ranges by insertion order. Keep the first
      // range and its cached effect alive, retiring from the end only.
      const tail = batch.subMeshes.at(-1);
      if (!tail) return false;
      if (draw !== tail) {
        draw.indexStart = tail.indexStart;
        draw.indexCount = tail.indexCount;
      }
      tail.dispose();
    }
  } else {
    draw.setBoundingInfo(batch.getBoundingInfo());
    if (draw.indexStart === firstIndex) {
      draw.indexStart = end;
      draw.indexCount = stop - end;
    } else {
      draw.indexCount = firstIndex - draw.indexStart;
      if (end < stop)
        SubMesh.AddToMesh(
          draw.materialIndex,
          0,
          batch.getTotalVertices(),
          end,
          stop - end,
          batch,
          batch,
          false,
        ).setBoundingInfo(batch.getBoundingInfo());
    }
  }
  return true;
}

/** Temporary visual-only native façades in the current observer's space.
 * Validated packets, world transforms, collision and picks have one owner
 * throughout. No extra builders, shadow casters or driver readiness polls. */
export class FacadePreview {
  private readonly selected = new Map<Mesh, Candidate>();
  private readonly batches = new Set<Mesh>();
  private readonly shown = new Map<Mesh, Vector3>();
  count = 0;

  constructor(private readonly shift: Vector3) {}

  /** @param old - Live observer. @param binding - Fully uploaded successor.
   * @param warming - Only fresh draws, all still disabled. Give the most
   * visible complete buildings the first existing shader checks. */
  *prioritize(old: WindowLease, binding: WindowLease["binding"], warming: WarmDraw[]) {
    const camera = warming[0]?.[0].getScene().activeCamera;
    if (!camera || !old.survey) return;
    // Filter by the relatively small incoming owner set before walking
    // the horizon. Never build a secondary city-wide occurrence index.
    const wanted = new Set<string>();
    const incoming = new Map<Instance, WarmDraw[]>();
    for (const [k, pair] of warming.entries()) {
      const group = binding.get(pair[0]),
        item = group?.instances[0];
      if (
        group &&
        item &&
        group.instances.length === 1 &&
        item.providerId.startsWith("buildings.")
      ) {
        wanted.add(item.id);
        const list = incoming.get(item);
        if (list) list.push(pair);
        else incoming.set(item, [pair]);
      }
      if (k % 128 === 127) yield 0;
    }
    if (!incoming.size) return;
    const runs = new Map<string, Run | undefined>();
    for (const [k, item] of old.survey.instances.entries()) {
      const part = item.meshes.find((p) => p.material === "survey" && p.part === "horizon");
      const batch = part && old.templates.get(part);
      if (
        !batch ||
        !batch.isEnabled() ||
        batch.subMeshes.length !== 1 ||
        !batch.subMeshes[0]?.IsGlobal ||
        batch.hasThinInstances
      )
        continue;
      for (const r of part.surfaces ?? []) {
        if (!wanted.has(r.part)) continue;
        // Ambiguous IDs must never punch a hole in a different owner's page.
        runs.set(
          r.part,
          runs.has(r.part)
            ? undefined
            : { batch, firstIndex: r.firstIndex, indexCount: r.indexCount },
        );
      }
      if (k % 8 === 7) yield 0;
    }
    // Do not sample a stale frustum immediately after a turn.
    camera.getViewMatrix();
    camera.getProjectionMatrix();
    const planes = Frustum.GetPlanes(camera.getTransformationMatrix());
    const eye = camera.globalPosition.clone();
    const queue: { candidate: Candidate; pairs: WarmDraw[] }[] = [];
    for (const [item, pairs] of incoming) {
      const range = runs.get(item.id);
      if (!range || pairs.length !== item.meshes.length || pairs.length + 1 > MAX_DRAWS) continue;
      const min = new Vector3(Infinity, Infinity, Infinity),
        max = min.negate();
      let triangles = 0;
      for (const [mesh] of pairs) {
        const box = mesh.getBoundingInfo().boundingBox;
        min.minimizeInPlace(box.minimumWorld);
        max.maximizeInPlace(box.maximumWorld);
        triangles += mesh.getTotalIndices() / 3;
      }
      min.subtractInPlace(this.shift);
      max.subtractInPlace(this.shift);
      if (
        planes.some((p) => {
          const n = p.normal;
          return (
            p.d +
              n.x * (n.x >= 0 ? max.x : min.x) +
              n.y * (n.y >= 0 ? max.y : min.y) +
              n.z * (n.z >= 0 ? max.z : min.z) <
            0
          );
        })
      )
        continue;
      const distance = Vector3.Distance(eye, Vector3.Clamp(eye, min, max));
      // Reject tiny silhouettes; sort by distance to the envelope, not the
      // ground pivot, so a camera near a high roof still promotes that owner.
      const span = Math.max(max.y - min.y, max.x - min.x, max.z - min.z);
      if (span < 0.08 * 2 * distance * Math.tan(camera.fov / 2)) continue;
      queue.push({
        candidate: {
          id: item.id,
          range,
          meshes: pairs.map((p) => p[0]),
          distance,
          triangles,
          awaiting: pairs.length,
        },
        pairs,
      });
      if (queue.length % 16 === 0) yield 0;
    }
    queue.sort(
      ({ candidate: a }, { candidate: b }) => a.distance - b.distance || a.id.localeCompare(b.id),
    );
    let draws = 0,
      triangles = 0,
      chosen = 0;
    const priority: WarmDraw[] = [];
    for (const { candidate, pairs } of queue) {
      if (draws + pairs.length + 1 > MAX_DRAWS || triangles + candidate.triangles > MAX_TRIANGLES)
        continue;
      for (const pair of pairs) {
        this.selected.set(pair[0], candidate);
        priority.push(pair);
      }
      triangles += candidate.triangles;
      draws += pairs.length + 1;
      if (++chosen === MAX_BUILDINGS) break;
    }
    if (priority.length) {
      let write = warming.length;
      for (let i = warming.length - 1; i >= 0; i--) {
        const p = warming[i];
        if (p && !this.selected.has(p[0])) warming[--write] = p;
      }
      for (const [k, pair] of priority.entries()) warming[k] = pair;
    }
  }

  /** @param mesh - A successfully warmed draw, reported exactly once. */
  ready(mesh: Mesh) {
    const group = this.selected.get(mesh);
    if (!group || --group.awaiting !== 0) return;
    this.batches.add(group.range.batch);
    if (!exclude(group.range)) return;
    for (const part of group.meshes) {
      this.shown.set(part, part.position.clone());
      part.position.subtractInPlace(this.shift);
      part.freezeWorldMatrix();
      part.isPickable = false;
      part.setEnabled(true);
    }
    this.count++;
  }

  /** Undo in the same tick as publication or cancellation, even after
   * shader failure. No hit table or staged contact data ever moved. */
  restore() {
    for (const [part, pos] of this.shown) {
      part.setEnabled(false);
      part.position.copyFrom(pos);
      part.freezeWorldMatrix();
      part.isPickable = true;
    }
    for (const batch of this.batches) {
      for (const extra of batch.subMeshes.slice(1)) extra.dispose();
      const draw = batch.subMeshes[0];
      if (draw) {
        draw.indexStart = 0;
        draw.indexCount = batch.getTotalIndices();
      }
      batch.setEnabled(true);
    }
  }
}
