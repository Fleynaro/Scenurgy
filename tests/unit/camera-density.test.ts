import { Camera } from "@babylonjs/core/Cameras/camera";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { NullEngine, NullEngineOptions } from "@babylonjs/core/Engines/nullEngine";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Viewport } from "@babylonjs/core/Maths/math.viewport";
import { Scene } from "@babylonjs/core/scene";
import { afterEach, expect, it } from "vitest";
import { pixelsPerMetre } from "../../apps/client/rendering/camera-density";

const engines: NullEngine[] = [];
afterEach(() => {
  for (const engine of engines.splice(0)) engine.dispose();
});

/** @param rightHanded - Select the scene's actual camera convention.
 * @returns A translated camera with an asymmetric viewport and mutable headless drawing-buffer options. */
function setup(rightHanded: boolean) {
  const options = new NullEngineOptions();
  options.renderWidth = 1000;
  options.renderHeight = 600;
  const engine = new NullEngine(options);
  engines.push(engine);
  const scene = new Scene(engine);
  scene.useRightHandedSystem = rightHanded;
  const camera = new FreeCamera("density", new Vector3(-9, 2, 7), scene);
  const sign = rightHanded ? -1 : 1;
  camera.setTarget(camera.position.add(new Vector3(0, 0, sign)));
  camera.minZ = 0.5;
  camera.viewport = new Viewport(0.1, 0.2, 0.7, 0.5);
  /** @param depth - Signed distance from the eye to the closest face.
   * @returns Eight world coordinates around an off-centre, two-metre-deep box. */
  function box(depth: number) {
    return [depth, depth + 2].flatMap((d) =>
      [-1, 1].flatMap((x) =>
        [-1, 1].map((y) => camera.position.add(new Vector3(x + 3, y, sign * d))),
      ),
    );
  }
  /** @param depth - Distance to the nearest face in metres.
   * @returns Independently measured screen separation for metre-long horizontal and vertical rulers. */
  function ruler(depth: number) {
    const origin = camera.position.add(new Vector3(3, 0, sign * depth));
    const transform = camera.getViewMatrix().multiply(camera.getProjectionMatrix());
    const viewport = camera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight());
    const project = (point: Vector3) =>
      Vector3.Project(point, Matrix.IdentityReadOnly, transform, viewport);
    const p = project(origin);
    return Math.max(
      ...[Vector3.Right(), Vector3.Up()].map((axis) => {
        const q = project(origin.add(axis));
        return Math.hypot(q.x - p.x, q.y - p.y);
      }),
    );
  }
  return { camera, box, ruler, options };
}
it.each([false, true])(
  "measures pixel rulers at the nearest depth in a translated camera (RH=%s)",
  (rightHanded) => {
    const { camera, box, ruler, options } = setup(rightHanded);
    for (const mode of [Camera.FOVMODE_VERTICAL_FIXED, Camera.FOVMODE_HORIZONTAL_FIXED]) {
      camera.fovMode = mode;
      for (const fov of [0.45, 1.3]) {
        camera.fov = fov;
        for (const depth of [2, 9])
          expect(pixelsPerMetre(camera, box(depth))).toBeCloseTo(ruler(depth), 4);
      }
    }
    // NullEngine keeps its drawing buffer in these options. Resize with the same
    // aspect so the projection remains fixed and only the pixel density doubles.
    const old = pixelsPerMetre(camera, box(6));
    options.renderWidth *= 2;
    options.renderHeight *= 2;
    expect(pixelsPerMetre(camera, box(6))).toBeCloseTo(2 * old, 5);
    camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
    camera.orthoLeft = -4;
    camera.orthoRight = 6;
    camera.orthoTop = 10;
    camera.orthoBottom = -5;
    for (const depth of [2, 42])
      expect(pixelsPerMetre(camera, box(depth))).toBeCloseTo(ruler(depth), 4);
  },
);
it("handles the eye and near intersections and rejects incomplete measurements", () => {
  const { camera, box } = setup(false);
  expect(pixelsPerMetre(camera, box(-5))).toBe(0);
  expect(pixelsPerMetre(camera, box(-1))).toBe(Infinity);
  expect(pixelsPerMetre(camera, box(0.25))).toBe(Infinity);
  expect(() => pixelsPerMetre(camera, box(4).slice(1))).toThrow(RangeError);
  const invalid = box(4);
  invalid[0] = new Vector3(NaN, 0, 1);
  expect(() => pixelsPerMetre(camera, invalid)).toThrow(RangeError);
  camera.viewport.width = 0;
  expect(() => pixelsPerMetre(camera, box(4))).toThrow(RangeError);
});

it("bounds tilted projections against independently projected rulers in 128 screen-plane directions", () => {
  const { camera, box } = setup(false);
  camera.projectionPlaneTilt = 0.22;
  const corners = box(3);
  const bound = pixelsPerMetre(camera, corners);
  const transform = camera.getViewMatrix().multiply(camera.getProjectionMatrix());
  const engine = camera.getEngine();
  const viewport = camera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight());
  // Use a centred finite difference of the actual Babylon projection at each
  // corner. The conservative bound may combine extrema from different corners.
  let measured = 0;
  for (const corner of corners) {
    for (let i = 0; i < 128; i++) {
      const angle = (2 * Math.PI * i) / 128;
      const delta = new Vector3(Math.cos(angle), Math.sin(angle), 0).scale(0.001);
      const a = Vector3.Project(
        corner.subtract(delta),
        Matrix.IdentityReadOnly,
        transform,
        viewport,
      );
      const b = Vector3.Project(corner.add(delta), Matrix.IdentityReadOnly, transform, viewport);
      measured = Math.max(measured, Math.hypot(a.x - b.x, a.y - b.y) / 0.002);
    }
  }
  expect(bound).toBeGreaterThanOrEqual(measured - 0.001);
  expect(bound).toBeLessThan(measured * 1.1);
});
