import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { FractureDelta, FractureShard } from "@scenurgy/asset-runtime";
import type { Vec3 } from "@scenurgy/contracts";
import type { FlightHost } from "./host";
import type { MovingBody } from "./recoil";
import { detachedSections, drift } from "./sections";
import { landing, type Landing } from "./landing";

/** @param host - The actual lit scene, including its foreground depth group.
 * @returns One reusable arcade tracer. Its screen offset makes travel legible,
 * but contact always follows the original camera ray, not the embellishment. */
export function tracer(host: FlightHost) {
  const dart = CreateSphere("Flight · pulse", { segments: 6, diameter: 1 }, host.scene);
  const finish = new StandardMaterial("Flight · glow", host.scene);
  finish.disableLighting = true;
  dart.material = finish;
  dart.renderingGroupId = host.group;
  dart.isPickable = false;
  dart.setEnabled(false);
  const from = Vector3.Zero(),
    to = Vector3.Zero();
  let thickness = 0;
  return {
    start(origin: Vec3, target: Vec3, cool: boolean, scale: number) {
      to.set(...target);
      from.set(...origin);
      const extent = Math.min(scale, Vector3.Distance(from, to));
      thickness = extent * (cool ? 0.0029 : 0.0045);
      const c = host.camera;
      // Start at the lower edge of the view. A ray from the exact optical
      // centre could only appear as a shrinking dot over the intended hit.
      const forward = c.target.subtract(c.position).normalize();
      const right = Vector3.Cross(forward, Vector3.Up()).normalize();
      const up = Vector3.Cross(right, forward);
      forward.scaleAndAddToRef(extent * 0.085, from);
      right.scaleAndAddToRef(extent * 0.015, from);
      up.scaleAndAddToRef(-extent * 0.023, from);
      finish.emissiveColor = cool ? new Color3(0.35, 1.2, 2.5) : new Color3(2.5, 0.84, 0.25);
      dart.position.copyFrom(from);
      dart.lookAt(to);
      dart.setEnabled(true);
    },
    show(t: number, target?: Vector3) {
      if (target) {
        to.copyFrom(target);
        dart.lookAt(to);
      }
      Vector3.LerpToRef(from, to, t, dart.position);
      const width = thickness * (0.3 + t * 0.7);
      dart.scaling.set(width, width, width * 14);
    },
    hide() {
      dart.setEnabled(false);
    },
    dispose() {
      dart.dispose();
      finish.dispose();
    },
  };
}

interface Piece {
  guard: Landing;
  readonly mesh: Mesh;
  readonly velocity: Vector3;
  readonly spin: Vector3;
  lifetime: number;
  remaining: number;
}
const capacity = 40;

/** @param host - Owns the original draws and the shared PBR material cache.
 * @param scale - One model length in the engine's coordinates.
 * @param body - Optional moving frame of the surviving assembly.
 * @returns Replacement meshes, debris and their common cleanup path. */
export function fragments(
  host: Pick<FlightHost, "scene" | "original" | "upload" | "wake" | "supportY">,
  scale: number,
  body?: MovingBody,
) {
  const altered = new Map<number, Mesh>();
  const pool: Piece[] = [];
  const sections = detachedSections(host, scale, body);
  let cursor = 0,
    visible = 0;

  function spawn(shard: FractureShard) {
    // Overflow recycles the oldest chip, never a permanent damaged surface.
    let piece = pool[cursor];
    if (!piece) {
      piece = {
        mesh: new Mesh("Flight · fragment", host.scene),
        guard: undefined,
        velocity: Vector3.Zero(),
        spin: Vector3.Zero(),
        remaining: 0,
        lifetime: 0,
      };
      pool.push(piece);
    }
    cursor = (cursor + 1) % capacity;
    if (piece.remaining <= 0) visible++;
    const { mesh } = piece;
    // The next piece may come from an entirely different vertex layout.
    mesh.geometry?.releaseForMesh(mesh, true);
    host.upload(mesh, shard.mesh);
    mesh.position.set(...shard.position);
    mesh.rotation.setAll(0);
    mesh.scaling.setAll(1);
    mesh.setEnabled(true);
    piece.velocity.set(...shard.velocity);
    piece.spin.set(...shard.spin);
    body?.release(mesh, shard.position, piece.velocity, piece.spin);
    piece.guard = landing(host.supportY, [mesh]);
    piece.remaining = piece.lifetime = shard.lifetime;
  }
  return {
    get count() {
      return visible;
    },
    get moving() {
      return visible > 0 || sections.moving;
    },
    get sectionCount() {
      return sections.count;
    },
    apply(delta: FractureDelta) {
      for (const { index, mesh: source } of delta.changed) {
        let replacement = altered.get(index);
        if (!replacement) {
          replacement = new Mesh("Flight · " + source.part, host.scene);
          if (body) replacement.parent = body.node;
          altered.set(index, replacement);
          host.original(index)?.setEnabled(false);
        }
        if (source.indices.length) {
          host.upload(replacement, source, index);
          replacement.setEnabled(true);
        } else replacement.setEnabled(false);
      }
      for (const group of delta.detached ?? []) sections.add(group);
      for (const shard of delta.debris) spawn(shard);
      host.wake();
    },
    tick(dt: number, gravity: boolean) {
      if (!dt) return;
      const pull = gravity ? scale * 0.085 : 0;
      sections.tick(dt, pull);
      if (!visible) return;
      for (const piece of pool) {
        if (piece.remaining <= 0) continue;
        const { mesh, velocity, spin } = piece;
        piece.remaining -= dt;
        if (piece.remaining <= 0) {
          visible--;
          mesh.setEnabled(false);
          continue;
        }
        // Stable opaque shading until the final short dissolve. No per-piece material clones.
        mesh.scaling.setAll(Math.min(1, piece.remaining / (piece.lifetime * 0.15)));
        drift(mesh, velocity, spin, pull, dt, piece.guard);
      }
    },
    dispose() {
      for (const [index, replacement] of altered) {
        replacement.dispose();
        host.original(index)?.setEnabled(true);
      }
      sections.dispose();
      for (const piece of pool) piece.mesh.dispose();
      pool.length = 0;
      altered.clear();
    },
  };
}
