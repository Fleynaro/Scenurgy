import { rotate, type MovingBody } from "./recoil";
import { glide } from "./receiver";
import { landing, type Landing } from "./landing";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { DetachedSection } from "@scenurgy/asset-runtime";
import type { FlightHost } from "./host";

/** Chips and released assemblies see the same live gravity change. No
 * frame-specific damping, so subdivision and pause do not alter drift.
 * @param node - A chip or a pivot shared by every draw of an assembly.
 * @param velocity - Accumulated motion; gravity changes it, never position alone.
 * @param spin - Angular rates in the inspection frame.
 * @param pull - Current gravity in model units. @param dt - Visible seconds.
 * @param guard - Optional support of the active stage. */
export function drift(
  node: TransformNode,
  velocity: Vector3,
  spin: Vector3,
  pull: number,
  dt: number,
  guard?: Landing,
) {
  if (guard?.settled) {
    const interval = glide(dt);
    velocity.scaleAndAddToRef(interval, node.position);
    if (node.rotationQuaternion) rotate(node.rotationQuaternion, spin, interval);
    else spin.scaleAndAddToRef(interval, node.rotation);
    const friction = Math.exp(-dt);
    velocity.scaleInPlace(friction);
    spin.scaleInPlace(friction);
    guard.project(node, velocity, spin);
    return;
  }
  velocity.scaleAndAddToRef(dt, node.position);
  node.position.y -= (pull * dt * dt) / 2;
  velocity.y -= pull * dt;
  if (node.rotationQuaternion) rotate(node.rotationQuaternion, spin, dt);
  else spin.scaleAndAddToRef(dt, node.rotation);
  guard?.project(node, velocity, spin);
}

interface Assembly {
  readonly pivot: TransformNode;
  readonly guard: Landing;
  readonly origin: Vector3;
  readonly velocity: Vector3;
  readonly spin: Vector3;
  readonly triangles: number;
  readonly draws: number;
}

const maxGroups = 16,
  maxDraws = 512,
  maxTriangles = 240_000;

/** @param host - A single model's existing PBR stage.
 * @param scale - Reference span, independent of world coordinates or camera.
 * @param body - Optional moving parent sampled only at release.
 * @returns An ordered residency pool. Sections never consume the short-lived
 * chip slots, shrink on a timer, or return to the intact model when retired.
 * Each material stream is uploaded once, not at the animation frequency. */
export function detachedSections(
  host: Pick<FlightHost, "scene" | "upload" | "supportY">,
  scale: number,
  body?: MovingBody,
) {
  const groups: Assembly[] = [];
  const reachSquared = (12 * scale) ** 2;
  let residentDraws = 0,
    residentTriangles = 0;

  function retire(index: number) {
    const [old] = groups.splice(index, 1);
    if (!old) return;
    residentDraws -= old.draws;
    residentTriangles -= old.triangles;
    // Child geometry belongs to this group. Its PBR materials and textures
    // are still owned by the inspector (including hidden original batches).
    old.pivot.dispose(false, false);
  }

  function add(section: DetachedSection) {
    const draws = section.meshes.length;
    const triangles = section.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
    if (
      !triangles ||
      draws !== section.sources.length ||
      draws > maxDraws ||
      triangles > maxTriangles
    )
      throw RangeError("Detached section exceeds the inspection budget");
    while (
      groups.length >= maxGroups ||
      residentDraws + draws > maxDraws ||
      residentTriangles + triangles > maxTriangles
    )
      retire(0);
    const pivot = new TransformNode("Flight · detached section", host.scene);
    const velocity = new Vector3(...section.velocity),
      spin = new Vector3(...section.spin);
    if (body) body.release(pivot, section.position, velocity, spin);
    else pivot.position.set(...section.position);
    const materials: Mesh[] = [];
    try {
      for (const [i, source] of section.meshes.entries()) {
        const mesh = new Mesh("Flight · detached " + source.part, host.scene);
        mesh.parent = pivot;
        materials.push(mesh);
        // The local stream keeps the author's actual UVs, colors, normals
        // and material ownership. No proxy boxes, per-frame bakes or clones.
        host.upload(mesh, source, section.sources[i]);
      }
    } catch (error) {
      pivot.dispose(false, false);
      throw error;
    }
    groups.push({
      pivot,
      guard: landing(section.supportY ?? host.supportY, materials),
      origin: pivot.position.clone(),
      velocity,
      spin,
      draws,
      triangles,
    });
    residentDraws += draws;
    residentTriangles += triangles;
  }

  return {
    add,
    get count() {
      return groups.length;
    },
    get moving() {
      return groups.some(
        (g) =>
          !g.guard?.settled ||
          g.velocity.lengthSquared() > (scale * 1e-6) ** 2 ||
          g.spin.lengthSquared() > 1e-10,
      );
    },
    tick(dt: number, pull: number) {
      if (!dt) return;
      for (let i = groups.length - 1; i >= 0; i--) {
        const entry = groups[i];
        if (!entry) continue;
        drift(entry.pivot, entry.velocity, entry.spin, pull, dt, entry.guard);
        // A far-away local origin must not make a piece disappear instantly.
        if (Vector3.DistanceSquared(entry.pivot.position, entry.origin) > reachSquared) retire(i);
      }
    },
    dispose() {
      while (groups.length) retire(groups.length - 1);
    },
  };
}
