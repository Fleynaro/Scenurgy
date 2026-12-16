import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Constants } from "@babylonjs/core/Engines/constants";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import { battleLimit, type Battle } from "./battle";
import type { Signals } from "./signals";
import type { SpacePose, Vec3 } from "./physics";
import { Quaternion } from "@babylonjs/core/Maths/math.vector";
import type { FlightExhaust } from "@scenurgy/star-wars-pack/spacecraft/flight";

// One depth-tested additive draw, not a full-screen effect or a dynamic
// light per contact. 'radial' is the core plus its soft falloff, in UVs.
const vertexSource = `
 attribute vec3 position;
 attribute vec4 color;
 attribute vec2 uv;
 uniform mat4 worldViewProjection;
 varying vec2 radial;
 varying vec4 tint;
 void main(){gl_Position=worldViewProjection*vec4(position,1.);radial=uv;tint=color;}
`;
const fragmentSource = `
 precision highp float;
 varying vec2 radial;
 varying vec4 tint;
 void main(){
   // The sign distinguishes an angular hot shard from a soft flare.
   if(tint.a < 0.){
      float shape=max(abs(radial.y+.16*radial.x)+.54*abs(radial.x+.31),abs(radial.x));
      float lobe=1.-smoothstep(.59,.81,shape);
      gl_FragColor=vec4(tint.rgb*(.65+.5*radial.x),-tint.a*lobe);
      return;
   }
   float rr=dot(radial,radial);
   float core=1.-smoothstep(.015,.18,rr);
   float glow=max(0.,1.-rr);
   gl_FragColor=vec4(tint.rgb+.85*core,tint.a*(.8*glow*glow+.72*core));
 }
`;

export interface ExhaustFrame {
  readonly outlets: readonly FlightExhaust[];
  readonly pose: SpacePose;
  readonly centre: readonly [number, number, number];
  readonly power: number;
  /** Presentation-only mask in the installed outlet's native slot order. */
  readonly failed?: number;
}
const maxOutlets = 20;

/** @param scene - Local presentation context; no feedback into physics.
 * @param battle - Story cast only, used for the existing presentation cues.
 * @param hulls - Bounded scene body count; reserve one pooled stream across
 * the hulls rather than a draw, light or timer per engine. */
export function flightEffects(scene: Scene, battle?: Battle, hulls = 1) {
  // Each remote can retire exactly once. Reserve its entire brief fan of
  // hot fragments in the existing stream, never a new mesh per fragment.
  const splinters = 12;
  const capacity =
    (battle ? 64 * 9 + battleLimit * splinters : 24 * 9) +
    Math.min(battleLimit, hulls) * maxOutlets * 3;
  const mesh = new Mesh("flight.afterglow", scene);
  const material = new ShaderMaterial(
    "flight.glow",
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ["position", "color", "uv"],
      uniforms: ["worldViewProjection"],
      needAlphaBlending: true,
    },
  );
  material.backFaceCulling = false;
  material.alphaMode = Constants.ALPHA_ADD;
  material.disableDepthWrite = true;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.isPickable = false;
  mesh.material = material;
  const positions = new Float32Array(capacity * 12),
    colors = new Float32Array(capacity * 16);
  const indices = new Uint16Array(capacity * 6),
    uv = new Float32Array(capacity * 8);
  for (let i = 0; i < capacity; i++) {
    const j = i * 4;
    uv.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8);
    indices.set([j, j + 1, j + 2, j, j + 2, j + 3], i * 6);
  }
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.colors = colors;
  data.uvs = uv;
  data.applyToMesh(mesh, true);
  const draw = mesh.subMeshes[0];
  if (!draw) throw Error("Missing pooled flight effect range");
  // The initial global submesh delegates to its owner's bounds. Reducing
  // its active indexCount makes it non-global, so Babylon's transparent
  // sorter needs bounds on the submesh itself. Reuse the owner's bounds
  // once; the additive stream has no per-frame culling or sort order.
  draw.setBoundingInfo(mesh.getBoundingInfo());
  const u = new Vector3(),
    v = new Vector3(),
    p = new Vector3(),
    line = new Vector3(),
    normal = new Vector3();
  const engineRotation = Quaternion.Identity(),
    plumeTip = new Vector3();
  let used = 0;
  function glint(
    at: Vector3,
    width: Vector3,
    height: Vector3,
    scale: number,
    rgb: number,
    alpha: number,
  ) {
    if (used >= capacity) return;
    for (let j = 0; j < 4; j++) {
      const a = (j === 0 || j === 3 ? -1 : 1) * scale,
        b = (j < 2 ? -1 : 1) * scale;
      const k = used * 4 + j;
      positions[3 * k] = at.x + a * width.x + b * height.x;
      positions[3 * k + 1] = at.y + a * width.y + b * height.y;
      positions[3 * k + 2] = at.z + a * width.z + b * height.z;
      colors[k * 4] = ((rgb >>> 16) & 255) / 255;
      colors[k * 4 + 1] = ((rgb >>> 8) & 255) / 255;
      colors[k * 4 + 2] = (rgb & 255) / 255;
      colors[k * 4 + 3] = alpha;
    }
    used++;
  }
  return {
    /** @param cues - Wall-clock-independent presentation state.
     * @param camera - The actual chase or pilot camera.
     * @param origin - Float64 position of the camera's ship. */
    frame(
      cues: Signals,
      camera: TargetCamera,
      origin: Vec3,
      engines: readonly ExhaustFrame[] = [],
      samples?: readonly SpacePose[],
    ) {
      if (!cues.active.length && !engines.length) {
        mesh.setEnabled(false);
        return;
      }
      mesh.setEnabled(true);
      used = 0;
      const matrix = camera.getWorldMatrix().m;
      Vector3.FromArrayToRef(matrix, 0, u);
      Vector3.FromArrayToRef(matrix, 4, v);
      for (const { outlets, pose, centre, power, failed = 0 } of engines) {
        if (pose.disabled || !outlets.length) continue;
        const offsetX = pose.position.x - origin.x;
        const offsetY = pose.position.y - origin.y;
        const offsetZ = pose.position.z - origin.z;
        const { x, y, z, w } = pose.rotation;
        engineRotation.set(x, y, z, w);
        for (let i = 0; i < Math.min(maxOutlets, outlets.length); i++) {
          const outlet = outlets[i];
          if (!outlet || (failed & (1 << i))) continue;
          const [ox, oy, oz] = outlet.position;
          const radius = outlet.radius;
          p.set(ox - centre[0], oy - centre[1], oz - centre[2]);
          p.rotateByQuaternionToRef(engineRotation, p).addInPlaceFromFloats(offsetX, offsetY, offsetZ);
          line.set(...outlet.direction).rotateByQuaternionToRef(engineRotation, line);
          p.addInPlaceFromFloats(
            line.x * radius * 0.52,
            line.y * radius * 0.52,
            line.z * radius * 0.52,
          );
          const rgb = outlet.rgb;
          glint(p, u, v, radius * (2.35 + power * 2.95), rgb, 0.04 + 0.58 * power);
          glint(p, u, v, radius * (1.1 + 1.03 * power), rgb, 0.11 + 0.81 * power);
          const span = radius * (0.3 + 3.7 * power);
          plumeTip.copyFrom(p).addInPlaceFromFloats(line.x * span, line.y * span, line.z * span);
          plumeTip.subtractToRef(camera.position, normal);
          Vector3.CrossToRef(line, normal, normal);
          if (normal.lengthSquared() > 0.00001) {
            normal.normalize().scaleInPlace(radius * (0.9 + power * 0.34));
            line.scaleInPlace(span);
            glint(plumeTip, line, normal, 1, rgb, 0.025 + power * 0.66);
          }
        }
      }
      for (const { event, style, radius, lifetime, age, bolts } of cues.active) {
        if (event.kind === "pass") continue; // resolved no-score cue never flashes
        const start = event.position;
        const x = start.x - origin.x,
          y = start.y - origin.y,
          z = start.z - origin.z;
        const t = age / lifetime;
        if (event.kind === "launch") {
          const exchange = event.exchange;
          const recipient = exchange && samples?.[exchange.to];
          const anchor = exchange && battle?.parts[exchange.to]?.mark;
          const rgb = exchange ? style.rgb : 0xff1726;
          // The arena already chose its cosmetic end point. This path
          // draws the travel from each actual emitter without adding hits.
          for (const { start: muzzle, end: initial } of bolts ?? []) {
            let end: Vec3 = initial;
            // Ordinary decorative hits keep their old animated destination.
            // A pass keeps the original launch-time picture point: the wing
            // may move aside, but the decorative streak never follows it.
            if (recipient && anchor && !exchange?.pass) {
              const r = recipient.rotation,
                b = recipient.position;
              engineRotation.set(r.x, r.y, r.z, r.w);
              plumeTip
                .set(anchor.x, anchor.y, anchor.z)
                .rotateByQuaternionToRef(engineRotation, plumeTip);
              end = plumeTip.addInPlaceFromFloats(b.x, b.y, b.z);
            }
            if (used + 3 > capacity) break;
            line.set(end.x - muzzle.x, end.y - muzzle.y, end.z - muzzle.z);
            const length = line.length();
            if (length < 0.01) continue;
            p.set(muzzle.x - origin.x, muzzle.y - origin.y, muzzle.z - origin.z);
            p.addInPlaceFromFloats(t * line.x, t * line.y, t * line.z);
            p.subtractToRef(camera.position, normal);
            const scale = Math.max(
              0.065,
              radius * (exchange ? 0.001 : 0.005),
              normal.length() * (exchange ? 0.0047 : 0.0065),
            );
            Vector3.CrossToRef(line, normal, normal);
            // A bolt directly along the view still has a small visible core.
            const halfLength = Math.min(length * 0.045, Math.max(scale * 11, radius * 0.05));
            if (normal.lengthSquared() > 1e-10) {
              line.scaleInPlace(halfLength / length);
              normal.normalize().scaleInPlace(scale * (style.shape === "streak" ? 0.8 : 1.3));
              glint(p, line, normal, 1, rgb, 0.94);
            }
            glint(p, u, v, scale * 1.35, rgb, 0.9);
            const flash = Math.max(0, 1 - t / 0.21);
            if (flash) {
              p.set(muzzle.x - origin.x, muzzle.y - origin.y, muzzle.z - origin.z);
              // Depth-tested highlight at the nozzle, not a whole-screen bloom.
              glint(p, u, v, scale * 0.95, exchange ? rgb : 0xff523a, flash);
            }
          }
        } else {
          const burst = event.kind === "disabled",
            size = Math.max(
              0.7,
              radius * (burst ? 0.66 : event.field ? 0.092 : 0.13),
              battle ? Math.hypot(x, y, z) * (burst ? 0.02 : 0.006) : 0,
            );
          const hot = event.field ? 0x2079ff : event.kind === "bump" ? 0x6ce6ff : 0xff9950;
          p.set(x, y, z);
          glint(p, u, v, size * (0.4 + t), hot, 1 - t);
          if (burst && battle && t < 0.98) {
            // Material groups disperse in the mount; these are the smaller
            // glowing edges between them. Seed their stagger from the local
            // presentation point so simultaneous retirements look distinct.
            for (let j = 0; j < splinters; j++) {
              const a = j * 2.39996 + 0.117 * start.z;
              const spread = size * (0.18 + (1 - (1 - t) ** 2) * (0.9 + 0.45 * (j % 5)));
              p.set(
                x + Math.cos(a) * spread,
                y + Math.sin(a) * spread,
                z + Math.sin(3 * a) * spread * 0.38,
              );
              const spin = a + (j % 2 ? 1 : -1) * (1.2 + (j % 3)) * t;
              u.scaleToRef(Math.cos(spin), line);
              v.scaleAndAddToRef(Math.sin(spin), line);
              v.scaleToRef(Math.cos(spin) * 0.3, normal);
              u.scaleAndAddToRef(-Math.sin(spin) * 0.3, normal);
              const extent = (0.1 + 0.033 * (j % 4)) * size * (1 - 0.66 * t);
              glint(p, line, normal, extent, j % 3 ? 0xffb456 : 0xff4b20, -(1 - t * t));
            }
          }
          const n = burst ? 8 : 4;
          for (let j = 0; j < n; j++) {
            const a = j * 2.4 + 0.18 * start.x;
            const reach = size * (0.17 + t * (1 + (j % 3)));
            p.set(x + Math.cos(a) * reach, y + Math.sin(a) * reach, z + Math.sin(a * 1.3) * reach);
            glint(p, u, v, size * (0.19 + 0.035 * (j % 4)), hot, 1 - t * t);
          }
        }
      }
      draw.indexCount = used * 6;
      if (used > 0) {
        // Fixed geometry/index buffers, with upload proportional to active
        // apertures and effects instead of the entire 27-hull reserve.
        mesh.getVertexBuffer("position")?.updateDirectly(positions.subarray(0, used * 12), 0);
        mesh.getVertexBuffer("color")?.updateDirectly(colors.subarray(0, used * 16), 0);
      }
    },
    dispose() {
      mesh.dispose();
      material.dispose();
    },
  };
}
