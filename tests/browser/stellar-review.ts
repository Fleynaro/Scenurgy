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

// Seed, catalogue vector, latitude, signed test bearing, LOD, zenith.
// The last sightline deliberately samples the true zenith, not the pole.
// Keep the first three aperture witnesses and three independent holdouts.
const compass = [
  [...stars[0], 90, 131, 0, false],
  [...stars[1], 90, 131, 1, false],
  [...stars[2], 90, 131, 2, false],
  [617, -24.389716796875, 89.57833251953124, 99.61095703125, -48, -72.75, 0, false],
  [185130705, -93.3961181640625, 96.52206787109375, -22.388369140625, 70, 64.25, 1, false],
  [1, 31.609370727539062, 78.5892401123047, 106.61049377441407, -90, 97.5, 2, false],
  [...stars[0], 0, 56.25, 0, true],
] as const;

/** @param scene - Existing review scene, with its previous optical lease retired.
 * @param camera - Observer turned with geographic north.
 * @param gl - Context for native aperture and nearby lunar landmark samples.
 * @param ready - Shader compilation and scene-readiness fence.
 * @returns Star on/off pairs for each compass orientation. */
export async function compassReview(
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
  const pixels = new Uint8Array(61 * 61 * 4),
    records = [];
  try {
    engine.setSize(161, 241, true);
    camera.position.set(0, 14, 0);
    camera.fov = 0.4;
    for (const [seed, x, y, z, lat, turn, level, zenith] of compass) {
      const radius = Math.hypot(x, y, z);
      // At midnight the stellar rotation is a half turn, independently
      // invertible by reflecting the direction through the meridian pole.
      // For an overhead star, z/(radius-y) = -tan(latitude); solving its
      // east and up components then gives the required hour angle.
      const phi = zenith ? Math.atan2(-z, radius - y) : (lat * Math.PI) / 180;
      const s = Math.sin(phi),
        c = Math.cos(phi);
      const d = 2 * (y * s - z * c);
      const hour = zenith
        ? 12 + (12 * Math.atan2(x / (radius * c), 1 - (radius - y) / (radius * c * c))) / Math.PI
        : 0;
      const yaw = zenith ? 0.48 : Math.atan2(-x, z + c * d);
      // The zenith projects exactly two rows above centre, so camera
      // construction has a finite horizontal heading even at this ray.
      const elevation = zenith
        ? Math.PI / 2 - Math.atan((4 * Math.tan(camera.fov / 2)) / 241)
        : Math.atan2(s * d - y, Math.hypot(x, z + c * d));
      // Put the lunar centre about 1.8 degrees from one stellar witness.
      // Moon-only captures independently verify camera and sky registration.
      const marker = seed === 9217;
      const sky = mountAtmosphere(scene, {
        seed: parseWorldSeed(seed),
        level,
        settings: {
          latitude: zenith ? (phi * 180) / Math.PI : lat,
          hour,
          cover: 0,
          daySeconds: 0,
          moonDiameter: 1.5,
          phase: marker ? 0.42658 : 0,
          declination: marker ? -54.448 : phi < 0 ? 25 : -25,
        },
      });
      try {
        await ready();
        const poses = [];
        for (const north of [0, turn, -turn, 180, -180, 0]) {
          const a = yaw + (north * Math.PI) / 180;
          camera.setTarget(new Vector3(Math.sin(a), 14 + Math.tan(elevation), -Math.cos(a)));
          const read = (strength: number) => {
            sky.edit({ north, stars: strength });
            scene.render();
            gl.readPixels(50, 90, 61, 61, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            if (gl.drawingBufferWidth !== 161 || gl.drawingBufferHeight !== 241 || gl.getError())
              throw Error("Missing compass frame");
            const centre = Number(pixels[((zenith ? 32 : 30) * 61 + 30) * 4 + 1]);
            let area = 0,
              mass = 0,
              u = 0,
              v = 0;
            // Green threshold separates the lit lunar terrain from the
            // halo. Only the no-star capture can be used as a landmark.
            if (marker && strength === 0)
              for (let k = 0; k < 61 * 61; k++) {
                const value = Number(pixels[k * 4 + 1]);
                if (value <= 115) continue;
                area++;
                mass += value;
                u += ((k % 61) - 30) * value;
                v += (Math.floor(k / 61) - 30) * value;
              }
            return { centre, area, x: mass ? u / mass : 0, y: mass ? v / mass : 0 };
          };
          const dark = read(0);
          poses.push({ north, dark, peak: read(1).centre });
        }
        records.push({ seed, marker, level, zenith, poses });
      } finally {
        sky.dispose();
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
