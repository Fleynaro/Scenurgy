import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { parseWorldSeed } from "@scenurgy/contracts";
import { mountAtmosphere } from "../../apps/client/rendering/atmosphere";

// Independent CPU sightlines from lattice/v1, not desired pixel colours.
// Inner cell (-20,143,115), outer cells (296,337,168) and (-49,128,-26).
// All three points miss the sampling sphere radially by 0.16–0.17 cells:
// the old wide lens saw them, the same centre ray at narrow FOV did not.
const stars = [
  [127, -66.48006591796874, 96.560419921875, 68.609833984375],
  [9217, 60.612557373046876, 101.61453674316407, -67.38923950195313],
  [477071, -68.499326171875, 108.5745703125, -45.386572265625],
] as const;

/** @param scene - Existing real review renderer.
 * @param camera - Perspective observer, temporarily pointing above the horizon.
 * @param gl - Context owning the framebuffer.
 * @param ready - Same shader error fence used for all other probes.
 * @returns Green channel of the central 3×3 pixels, dark control and subpixel motion.
 * Odd dimensions put a hardware fragment exactly on the optical axis. Vary
 * height and FOV independently; a narrow sensor bounds work without faking
 * the vertical focal length or the actual drawing-buffer pixel cone. */
export async function stellarReview(
  scene: Scene,
  camera: TargetCamera,
  gl: WebGL2RenderingContext,
  ready: () => Promise<unknown>,
) {
  const engine = scene.getEngine();
  const width = engine.getRenderWidth(),
    height = engine.getRenderHeight(),
    fov = camera.fov;
  const start = camera.position.clone(),
    rotation = camera.rotation.clone();
  const pixels = new Uint8Array(3 * 3 * 4),
    records = [];
  try {
    camera.position.set(0, 5, 0);
    for (const [seed, x, y, z] of stars) {
      // At the north pole at midnight the stellar transform reverses X/Z
      // and preserves Y. The new moon and sun remain below the horizon.
      const axis = new Vector3(-x, y, -z).normalize();
      const side = Vector3.Cross(axis, Vector3.Up()).normalize();
      const up = Vector3.Cross(side, axis).normalize();
      for (const level of [0, 1, 2] as const) {
        const sky = mountAtmosphere(scene, {
          level,
          seed: parseWorldSeed(seed),
          settings: { latitude: 90, hour: 0, declination: -25, phase: 0, daySeconds: 0, cover: 0 },
        });
        try {
          await ready();
          for (const [h, angle] of [
            [441, 1.03],
            [441, 0.49],
            [1081, 0.49],
            [1081, 1.03],
            [441, 1.03],
          ] as const) {
            camera.fov = angle;
            engine.setSize(61, h, true);
            const span = (2 * Math.tan(angle / 2)) / h;
            const read = (dx: number, dy: number) => {
              camera.setTarget(
                camera.position
                  .add(axis)
                  .add(side.scale(dx * span))
                  .add(up.scale(dy * span)),
              );
              scene.render();
              gl.readPixels(29, (h - 3) / 2, 3, 3, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
              if (gl.drawingBufferWidth !== 61 || gl.drawingBufferHeight !== h || gl.getError())
                throw Error("Wrong stellar aperture");
              return Array.from(pixels.filter((_, i) => i % 4 === 1));
            };
            sky.edit({ stars: 0 });
            const dark = read(0, 0);
            sky.edit({ stars: 1 });
            const centre = read(0, 0);
            const quarter = read(0.25, 0);
            const corner = read(0.5, 0.5);
            const adjacent = read(0, 1);
            records.push({ seed, level, h, angle, dark, centre, quarter, corner, adjacent });
          }
        } finally {
          sky.dispose();
        }
      }
    }
    return records;
  } finally {
    engine.setSize(width, height, true);
    camera.fov = fov;
    camera.position.copyFrom(start);
    camera.rotation.copyFrom(rotation);
  }
}
