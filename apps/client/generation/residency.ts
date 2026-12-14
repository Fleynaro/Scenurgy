import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Instance } from "@scenurgy/generation-pack";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { observer } from "./cameras";
import type { surfaces } from "./materials";
import type { FrameData } from "./gateway";
import { offset } from "./follow";

type Group = { part: GalleryMesh; instances: Instance[] };
type Binding = Map<AbstractMesh, Group>;
interface WindowLease {
  readonly origin: ReturnType<typeof offset>;
  readonly binding: Binding;
  readonly templates: Map<GalleryMesh, Mesh>;
  readonly casters: Mesh[];
  readonly center: Vector3;
  readonly size: Vector3;
  readonly span: number;
  readonly triangles: number;
  readonly retained: number;
}

/** A replacement is staged only once all page and fringe packets are
 * admitted. Preserve GPU buffers, instance indices and material identity
 * when a page is still visible. A GPU allocation error on a new page leaves
 * the previous transforms and the selection table untouched. */
export function install(
  frame: FrameData,
  create: ReturnType<typeof surfaces>,
  old?: WindowLease,
): WindowLease {
  const origin = offset(frame.center),
    toLocal = observer(frame.center);
  const groups = new Map<GalleryMesh, Instance[]>();
  const binding: Binding = new Map();
  const templates = new Map<GalleryMesh, Mesh>();
  const casters: Mesh[] = [],
    fresh: Mesh[] = [],
    retained: Mesh[] = [];
  let triangles = 0;
  const backdrop = [...(frame.surround ?? []), ...(frame.apron ? [frame.apron] : [])];
  const horizon = new Set(backdrop.flatMap((i) => i.meshes));
  for (const item of [...frame.instances, ...backdrop])
    for (const part of item.meshes) {
      const previous = groups.get(part);
      if (previous) previous.push(item);
      else groups.set(part, [item]);
      triangles += part.indices.length / 3;
    }
  if (!groups.size)
    throw Error("No visible objects on this page. Fit your features or request another page.");
  try {
    for (const [part, instances] of groups) {
      const candidate = old?.templates.get(part);
      const prior = candidate && old?.binding.get(candidate)?.instances;
      let mesh: Mesh;
      if (
        candidate &&
        prior &&
        prior.length === instances.length &&
        prior.every((item, k) => item === instances[k])
      ) {
        mesh = candidate;
        retained.push(mesh);
      } else {
        mesh = create(part);
        fresh.push(mesh);
        const first = instances[0];
        if (!first) throw Error("Empty template group");
        if (instances.length === 1) {
          mesh.position = toLocal(first.at);
          mesh.rotation.y = first.yaw;
        } else {
          const transforms = new Float32Array(16 * instances.length);
          for (const [k, item] of instances.entries()) {
            Matrix.RotationY(item.yaw)
              .setTranslation(toLocal(item.at))
              .copyToArray(transforms, k * 16);
          }
          mesh.thinInstanceSetBuffer("matrix", transforms, 16, true);
          mesh.thinInstanceEnablePicking = true;
        }
        // The gallery daylight cube lives in group 0, only half a far
        // plane away along each axis. It writes no depth but, as an alpha
        // test draw, can overwrite already-drawn opaque terrain behind it.
        // Paint *all* land and stock together, after the sky and stars.
        mesh.renderingGroupId = 1;
        mesh.isPickable = !horizon.has(part);
        mesh.receiveShadows = !part.unlit && !horizon.has(part);
        mesh.freezeWorldMatrix();
      }
      if (!horizon.has(part) && (part.opacity ?? 1) >= 0.98 && !part.unlit && !part.background)
        casters.push(mesh);
      binding.set(mesh, { part, instances });
      templates.set(part, mesh);
    }
  } catch (error) {
    for (const mesh of fresh) mesh.dispose();
    create.sweep();
    throw error;
  }

  if (old) {
    const dx = old.origin[0] - origin[0],
      dz = old.origin[1] - origin[1];
    for (const mesh of retained) {
      mesh.unfreezeWorldMatrix();
      mesh.position.x += dx;
      mesh.position.z += dz;
      mesh.freezeWorldMatrix();
    }
    for (const mesh of old.binding.keys()) if (!binding.has(mesh)) mesh.dispose();
    create.sweep();
  }
  const low = new Vector3(Infinity, Infinity, Infinity),
    high = low.negate();
  // Never include the backdrop in orbit framing or directional shadow fit.
  for (const [mesh, group] of binding) {
    if (horizon.has(group.part)) continue;
    const box = mesh.getBoundingInfo().boundingBox;
    low.minimizeInPlace(box.minimumWorld);
    high.maximizeInPlace(box.maximumWorld);
  }
  const center = high.add(low).scale(0.5),
    size = high.subtract(low);
  const span = Math.max(1, size.x, size.y, size.z);
  return {
    origin,
    binding,
    templates,
    casters,
    center,
    size,
    span,
    triangles,
    retained: retained.length,
  };
}
