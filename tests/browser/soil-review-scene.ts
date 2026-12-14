import type { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { WindowHorizon } from "../../apps/client/rendering/atmosphere/horizon";
import { bindSoil } from "../../apps/client/terrain/rendering/soil-binding";
import { SoilFinish, soilAttribute } from "../../apps/client/terrain/rendering/soil-finish";

/** @param a - First patch. @param b - Same rays after a controlled change.
 * @returns Mean and worst 8-bit differences across actual colour pixels. */
function difference(a: Uint8Array, b: Uint8Array) {
  let peak = 0,
    total = 0;
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(Number(a[i]) - Number(b[i]));
    peak = Math.max(peak, d);
    total += d;
  }
  return { mean: total / (a.length * 0.75), peak };
}

/** @param engine - Borrow the review canvas; no UI or additional context.
 * @param gl - Its real WebGL2 context. @returns Program, climate and
 * signed-origin controls on one matte ruler. Same vertex colour throughout;
 * thus these comparisons cannot pass from a palette or geometry swap. */
export async function reviewSoil(engine: Engine, gl: WebGL2RenderingContext) {
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const camera = new TargetCamera("survey", new Vector3(0, 1, 1), scene);
  camera.minZ = 0.1;
  const sun = new DirectionalLight("sun", new Vector3(0.69, -1, -0.31), scene);
  sun.intensity = 2.4;
  const fill = new HemisphericLight("fill", Vector3.Up(), scene);
  fill.intensity = 0.25;
  const results = [],
    snow = [],
    oblique = [];
  const full = new Map<number, { near: Uint8Array; far: Uint8Array }>(),
    profiles = [];
  // Compiling a temporary effect does not make the actual board ready.
  // A hot cache can return from forceCompilation before the new scene's
  // material resources complete; every clear-only frame would then agree.
  const ready = async (board: Mesh) => {
    await scene.whenReadyAsync();
    let draws = 0;
    board.onBeforeDrawObservable.add(() => {
      const program: unknown = gl.getParameter(gl.CURRENT_PROGRAM);
      if (!(program instanceof WebGLProgram)) throw Error("No active soil program");
      const at = gl.getAttribLocation(program, soilAttribute);
      if (
        at < 0 ||
        !gl.getVertexAttrib(at, gl.VERTEX_ATTRIB_ARRAY_ENABLED) ||
        gl.getVertexAttrib(at, gl.VERTEX_ATTRIB_ARRAY_TYPE) !== gl.UNSIGNED_BYTE ||
        !gl.getVertexAttrib(at, gl.VERTEX_ATTRIB_ARRAY_NORMALIZED)
      )
        throw Error("No active signed climate");
      draws++;
    });
    return () => {
      draws = 0;
      scene.render();
      if (draws !== 1) throw Error("Missing soil frame");
    };
  };
  try {
    for (const compact of [false, true]) {
      const board = CreateGround("ruler", { width: 16, height: 16 }, scene);
      const material = new PBRMaterial("loam", scene);
      material.albedoColor = new Color3(0.24, 0.23, 0.14);
      material.metallic = 0;
      material.roughness = 0.94;
      new WindowHorizon(material, () => undefined);
      const soil = new SoilFinish(material, compact);
      const dry = [189, 19, 0, 255],
        wet = [138, 181, 254, 255],
        cold = [12, 47, 10, 255],
        rim = [189, 19, 0, 0];
      const climate = (c: number[]) => {
        bindSoil(
          board,
          Uint8Array.from(Array.from({ length: board.getTotalVertices() }, () => c).flat()),
        );
      };
      climate(dry);
      board.material = material;
      const draw = await ready(board);
      const capture = (x: number, z: number, dx = 0, dz = 0, distance = 1) => {
        // Hold framing and the analysed region fixed. Expanding an unmarked
        // ruler changes footprint, not this material's world-metre frequencies.
        board.scaling.set(distance, 1, distance);
        board.position.set(-dx, 0, -dz);
        camera.position.set(-dx, distance, distance - dz);
        camera.setTarget(board.position);
        soil.frame.move([x + dx, z + dz]);
        draw();
        const bytes = new Uint8Array(128 * 96 * 4);
        gl.readPixels(
          (gl.drawingBufferWidth - 128) >> 1,
          (gl.drawingBufferHeight - 96) >> 1,
          128,
          96,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          bytes,
        );
        return bytes;
      };
      // The x phase of 5.3 cells/m crosses its integer wrap. The second
      // projection sits just inside the opposite signed camera limits.
      for (const [x, z] of [
        [1024 / 5.3, -1024 / 0.62],
        [2147483640 * 64, -2147483640 * 64],
      ] as const) {
        climate(dry);
        const near = capture(x, z);
        const shifted = difference(near, capture(x, z, 64, -64));
        const remote = difference(near, capture(x - 31, z + 17));
        const returned = difference(near, capture(x, z));
        const far = capture(x, z, 0, 0, 177);
        const previous = full.get(x);
        if (previous)
          profiles.push({
            near: difference(previous.near, near),
            far: difference(previous.far, far),
          });
        else full.set(x, { near, far });
        const horizon = capture(x, z, 0, 0, 1500);
        climate(wet);
        const wetResponse = difference(near, capture(x, z));
        climate(cold);
        const snowResponse = difference(near, capture(x, z));
        climate(rim);
        const structure = difference(near, capture(x, z));
        const filtered = difference(horizon, capture(x, z, 0, 0, 1500));
        results.push({
          compact,
          x,
          z,
          shifted,
          remote,
          returned,
          wetResponse,
          snowResponse,
          structure,
          filtered,
        });
      }
      // Keep the blue-biased bright bank swatch from the real snow plateau.
      // Illuminate it to clipping with the untouched collar as a positive
      // control. Merely drawing a dark plate is not sufficient: the response
      // must stay pale, retain variation and survive the signed origin shift.
      material.albedoColor.set(0.76, 0.82, 0.88);
      sun.intensity = 4.5;
      climate([12, 47, 10, 0]);
      const collar = capture(4095, -513);
      climate(cold);
      const frost = capture(4095, -513);
      const shiftedFrost = capture(4095, -513, 64, -64);
      const luminance = (pixels: Uint8Array) => {
        let clipped = 0,
          total = 0,
          squares = 0;
        const count = pixels.length / 4;
        for (let i = 2; i < pixels.length; i += 4) {
          const blue = Number(pixels[i]);
          if (blue === 255) clipped++;
          total += blue;
          squares += blue * blue;
        }
        return {
          clipped: clipped / count,
          mean: total / count,
          deviation: Math.sqrt(squares / count - (total / count) ** 2),
        };
      };
      snow.push({
        compact,
        collar: luminance(collar),
        frost: luminance(frost),
        shifted: difference(frost, shiftedFrost),
      });
      sun.intensity = 2.4;
      material.albedoColor.set(0.24, 0.23, 0.14);
      // Keep both material variants alive to expose effect-cache aliasing.
      board.setEnabled(false);
      // Independently offset the camera off the principal axes on the
      // four-metre fan interior pitch; do not replace the 16m stress plane.
      const cells = CreateGround("signed pitch", { width: 16, height: 16, subdivisions: 4 }, scene);
      cells.material = material;
      bindSoil(
        cells,
        Uint8Array.from(Array.from({ length: cells.getTotalVertices() }, () => dry).flat()),
      );
      const obliqueDraw = await ready(cells);
      const scan = (shift: number) => {
        cells.position.set(-shift, 0, 0);
        camera.position.set(1.47 - shift, 1.8, -1.93);
        camera.setTarget(cells.position);
        soil.frame.move([-847541 * 64 + shift, 1391087 * 64]);
        obliqueDraw();
        const pixels = new Uint8Array(128 * 96 * 4);
        gl.readPixels(
          (gl.drawingBufferWidth - 128) >> 1,
          (gl.drawingBufferHeight - 96) >> 1,
          128,
          96,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          pixels,
        );
        return pixels;
      };
      const initial = scan(0);
      oblique.push({
        compact,
        rebase: difference(initial, scan(-64)),
        returned: difference(initial, scan(0)),
      });
      cells.setEnabled(false);
    }
    return { results, profiles, oblique, snow, error: gl.getError() };
  } finally {
    scene.dispose();
  }
}
