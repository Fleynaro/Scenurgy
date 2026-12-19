import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { SpotLight } from "@babylonjs/core/Lights/spotLight";
import type { Scene } from "@babylonjs/core/scene";
import {
  periodLightPoint,
  periodLightPower,
} from "@scenurgy/indoor-props-pack/period-lights/profile";
import type { Instance, ProjectedMesh } from "@scenurgy/generation-pack";

type RGB = readonly [number, number, number];
export type Lanthorn = Readonly<{
  instanceId: string;
  x: number;
  y: number;
  z: number;
  height: number;
  color: RGB;
  emission: number;
  period?: Readonly<{ range: number; intensity: number; dx: number; dz: number }>;
}>;
export const STREET_PRACTICALS = 2;
/** One scene-wide night factor keeps the flame and its real spill in sync. */
export const practicalDarkness = (darkness: number) =>
  Math.min(1, Math.max(0, (darkness - 0.58) / 0.42));

export const PERIOD_LIGHT_PROVIDER = "indoor-props.period-light";

export const periodFixture = (classId: string) =>
  classId === "wall-oil-lantern" || classId === "sheltered-brazier";

/** Use the native anchor only for the provider that certifies it. */
export function periodLamp(i: Instance) {
  return periodFixture(i.classId) && i.providerId === PERIOD_LIGHT_PROVIDER
    ? periodLightPoint(i.params)
    : undefined;
}

/** The native builder reserves the glow material batch for one circuit.
 * Its anchor names one range; the wick tip and other linked ranges share it. */
export function periodEmitter(mesh: ProjectedMesh, part: string) {
  const ranges = mesh.surfaces;
  return ranges?.length
    ? mesh.material === "glow" && ranges.some((r) => r.part === part)
    : mesh.part === part;
}

/** The same physical street fixture on the automatic courtyard circuit.
 * Never infer the circuit from a name, an authored ID or a mere material. */
export function entryPathFixture(i: Instance) {
  return i.classId === "entry-path-light" && i.providerId === "streetscape.street-light";
}

export function lampPoints(instances: readonly Instance[], darkness = 1): Lanthorn[] {
  const points: Lanthorn[] = [];
  for (const i of instances) {
    const entryPath = entryPathFixture(i);
    if (entryPath && darkness <= 0) continue;
    if (i.classId !== "street-light" && !entryPath) {
      const p = periodLamp(i);
      if (!p || !i.meshes.some((mesh) => periodEmitter(mesh, p.part))) continue;
      const power = periodLightPower(p.mode, darkness, p.brightness);
      if (power <= 0) continue;
      const cos = Math.cos(i.yaw),
        sin = Math.sin(i.yaw);
      // Tilt wall light out of the hosting surface. A low brazier starts
      // almost at grade and still uses the same two-slot scene pool.
      const outward = i.classId === "wall-oil-lantern" ? 0.38 : 0;
      points.push({
        instanceId: i.id,
        x: i.at.x + p.x * cos + p.z * sin,
        y: i.at.y + p.y,
        z: i.at.z - p.x * sin + p.z * cos,
        height: p.y,
        color: [(p.color >>> 16) / 255, ((p.color >>> 8) & 255) / 255, (p.color & 255) / 255],
        emission: p.emission * power,
        period: {
          range: p.range,
          intensity: p.candela * power,
          dx: outward * sin,
          dz: outward * cos,
        },
      });
      continue;
    }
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
        instanceId: i.id,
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
    read(instances: readonly Instance[], current: readonly [number, number], nextDarkness = darkness) {
      darkness = nextDarkness;
      origin = current;
      points = lampPoints(instances, darkness);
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
        if (p.period ? d > (p.period.range * 2.1) ** 2 : darkness <= 0) continue;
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
          light.metadata = undefined;
          continue;
        }
        // Keep the actual winning occurrence inspectable without growing
        // the active-light pool or projecting one emitter per path.
        light.metadata = { instanceId: p.instanceId };
        light.position.set(p.x - origin[0], p.y, p.z - origin[1]);
        light.diffuse = Color3.FromArray(p.color).toLinearSpace();
        light.direction.set(p.period?.dx ?? 0, -1, p.period?.dz ?? 0).normalize();
        light.angle = p.period ? 2.55 : 1.8;
        light.exponent = p.period ? 1 : 2;
        if (p.period) {
          light.range = p.period.range;
          const distance = Math.hypot(x - p.x, z - p.z);
          const edge = Math.max(0, Math.min(1, 2.1 - distance / p.period.range));
          light.intensity = p.period.intensity * edge;
          continue;
        }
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
