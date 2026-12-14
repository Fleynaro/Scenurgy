import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Constants } from "@babylonjs/core/Engines/constants";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import type { Signals } from "./signals";
import type { Vec3 } from "./physics";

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
   float rr=dot(radial,radial);
   float core=1.-smoothstep(.0,.065,rr);
   float glow=max(0.,1.-rr);
   gl_FragColor=vec4(tint.rgb+.7*core,tint.a*(.65*glow*glow+.65*core));
 }
`;
const capacity = 24 * 9;

/** @param scene - Local presentation context; no feedback into physics.
 * @returns One fixed-capacity stream. The three styles are authored cues,
 * not a per-model switch. Archive and simulation never retain particles. */
export function flightEffects(scene: Scene) {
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
  const u = new Vector3(),
    v = new Vector3(),
    p = new Vector3(),
    line = new Vector3(),
    normal = new Vector3();
  let used = 0;
  function glint(
    at: Vector3,
    width: Vector3,
    height: Vector3,
    scale: number,
    rgb: number,
    alpha: number,
  ) {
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
    frame(cues: Signals, camera: TargetCamera, origin: Vec3) {
      if (!cues.active.length) {
        mesh.setEnabled(false);
        return;
      }
      mesh.setEnabled(true);
      used = 0;
      const matrix = camera.getWorldMatrix().m;
      Vector3.FromArrayToRef(matrix, 0, u);
      Vector3.FromArrayToRef(matrix, 4, v);
      for (const { event, style, radius, lifetime, age } of cues.active) {
        const start = event.position;
        const x = start.x - origin.x,
          y = start.y - origin.y,
          z = start.z - origin.z;
        const t = age / lifetime;
        if (event.kind === "launch") {
          const end = event.end;
          // Fictional bolts keep a legible silhouette rather than stretching
          // arbitrarily to fill the range of the game cue.
          const travel = style.shape === "streak" ? 0.11 : style.shape === "halo" ? 0.042 : 0.067;
          const fraction = travel + (1 - 2 * travel) * Math.min(1, t * 1.3);
          line.set(end.x - start.x, end.y - start.y, end.z - start.z);
          p.set(x + line.x * fraction, y + line.y * fraction, z + line.z * fraction);
          p.subtractToRef(camera.position, normal);
          const size = Math.max(0.03 * radius, normal.length() * 0.0035);
          Vector3.CrossToRef(line, normal, normal);
          normal.normalize().scaleInPlace(size * (style.shape === "streak" ? 0.66 : 1));
          const length = line.length();
          line.scaleInPlace(
            Math.min(travel, Math.max(2.4 * size, 1.6 * radius) / Math.max(0.001, length)),
          );
          if (normal.lengthSquared() > 0.00001) glint(p, line, normal, 1, style.rgb, 1 - t * t);
          glint(p, u, v, size * (style.shape === "halo" ? 4 : 1.65), style.rgb, 1 - t);
          if (style.shape === "spark") {
            normal.normalize().scaleInPlace(0.13);
            glint(p, u, normal, 2 * size, style.rgb, 0.55 * (1 - t));
            glint(p, normal, v, 2 * size, style.rgb, 0.55 * (1 - t));
          }
        } else {
          const burst = event.kind === "disabled",
            size = Math.max(0.7, radius * (burst ? 0.66 : 0.13));
          const hot = event.kind === "bump" ? 0x6ce6ff : 0xff9950;
          p.set(x, y, z);
          glint(p, u, v, size * (0.4 + t), hot, 1 - t);
          const n = burst ? 8 : 4;
          for (let j = 0; j < n; j++) {
            const a = j * 2.4 + 0.18 * start.x;
            const reach = size * (0.17 + t * (1 + (j % 3)));
            p.set(x + Math.cos(a) * reach, y + Math.sin(a) * reach, z + Math.sin(a * 1.3) * reach);
            glint(p, u, v, size * (0.19 + 0.035 * (j % 4)), hot, 1 - t * t);
          }
        }
      }
      // Clear the unused tail; stale quads collapse instead of flashing again.
      positions.fill(0, used * 12);
      mesh.updateVerticesData("position", positions);
      mesh.updateVerticesData("color", colors);
    },
    dispose() {
      mesh.dispose();
      material.dispose();
    },
  };
}
