import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { SpotLight } from "@babylonjs/core/Lights/spotLight";
import type { Scene } from "@babylonjs/core/scene";
import type { Instance } from "@scenurgy/generation-pack";

type RGB = readonly [number, number, number];
export type Lanthorn = Readonly<{
  x: number;
  y: number;
  z: number;
  height: number;
  color: RGB;
  emission: number;
}>;
export const STREET_PRACTICALS = 2;

export function lampPoints(instances: readonly Instance[]): Lanthorn[] {
  const points: Lanthorn[] = [];
  for (const i of instances) {
    if (i.classId !== "street-light") continue;
    const cos = Math.cos(i.yaw),
      sin = Math.sin(i.yaw);
    for (const p of i.meshes) {
      const emission = p.emission ?? 0;
      if (emission <= 0 || p.positions.length < 9) continue;
      // The projected provider still owns lamp geometry and color. Do not infer
      // head positions from pole height or assume all lamps share one arm.
      let x0 = Infinity,
        z0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        z1 = -Infinity;
      for (let k = 0; k + 2 < p.positions.length; k += 3) {
        const x = p.positions[k] ?? 0,
          y = p.positions[k + 1] ?? 0,
          z = p.positions[k + 2] ?? 0;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        z0 = Math.min(z0, z);
        z1 = Math.max(z1, z);
        y0 = Math.min(y0, y);
      }
      const x = (x0 + x1) * 0.5,
        z = (z0 + z1) * 0.5;
      if (y0 < 1.6) continue;
      points.push({
        x: i.at.x + x * cos + z * sin,
        y: i.at.y + y0 - 0.06,
        z: i.at.z - x * sin + z * cos,
        height: y0,
        color: p.color,
        emission,
      });
    }
  }
  return points;
}

/** Only the closest two active fixtures emit real scene light. More distant
 * heads retain existing lens emission, without adding a light per fixture. */
export function streetPracticalLights(scene: Scene, darkness: number) {
  const lights = Array.from({ length: STREET_PRACTICALS }, (_, n) => {
    const light = new SpotLight(
      "Street spill " + String(n + 1),
      new Vector3(),
      new Vector3(0, -1, 0),
      1.8,
      2,
      scene,
    );
    // Keep the shader layout stable during flight. A dormant point emits nothing.
    light.intensity = 0;
    return light;
  });
  let points: Lanthorn[] = [],
    lastX = Infinity,
    lastZ = Infinity,
    lastY = Infinity;
  let origin: readonly [number, number] = [0, 0];
  return {
    read(instances: readonly Instance[], current: readonly [number, number]) {
      origin = current;
      points = lampPoints(instances);
      lastX = lastZ = lastY = Infinity;
    },
    follow(view: Vector3) {
      const x = origin[0] + view.x,
        z = origin[1] + view.z;
      if (Math.abs(lastX - x) + Math.abs(lastZ - z) + Math.abs(lastY - view.y) < 2.5) return;
      lastX = x;
      lastZ = z;
      lastY = view.y;
      let a: Lanthorn | undefined,
        b: Lanthorn | undefined,
        d0 = 40 ** 2,
        d1 = d0;
      for (const p of points) {
        const d = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d < d0) {
          b = a;
          d1 = d0;
          a = p;
          d0 = d;
        } else if (d < d1) {
          b = p;
          d1 = d;
        }
      }
      for (const [i, p] of [a, b].entries()) {
        const light = lights[i];
        if (!light) continue;
        if (!p || view.y - p.y > 34) {
          light.intensity = 0;
          continue;
        }
        light.position.set(p.x - origin[0], p.y, p.z - origin[1]);
        light.diffuse = Color3.FromArray(p.color).toLinearSpace();
        light.range = Math.min(26, p.height * 2.5);
        const blend = Math.max(0, Math.min(1, (40 - Math.hypot(x - p.x, z - p.z)) / 12));
        // A compact glow lens can use low emissive radiance without implying a
        // sub-lumen street fixture. Aim for a modest pool at pavement height,
        // capped for tall poles; brighter textures still cannot blow out the road.
        const head = Math.min(1.35, p.emission / 0.15);
        light.intensity = darkness * blend * head * Math.min(300, p.height ** 2 * 8);
      }
    },
  };
}
