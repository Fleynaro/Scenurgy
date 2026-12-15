import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Scene } from "@babylonjs/core/scene";
import type { Vec2 } from "@scenurgy/contracts";
import type { MotionVec as V } from "@scenurgy/asset-sdk";
import type { GroundBlock } from "../drive/contact";
import { offset, subtract } from "./pulse";

type Bolt = { readonly from: V; readonly to: V; readonly at: number };
const v3 = (p: V) => Vector3.FromArray(p);

/** Fixed-size draw inventory. No meshes are allocated on fire or impact. */
export function pulseView(scene: Scene, sites: readonly GroundBlock[]) {
  const root = new TransformNode("City Arcade Pulse", scene);
  const mat = (name: string, color: string, emission = 0) => {
    const m = new PBRMaterial(name, scene);
    m.albedoColor = Color3.FromHexString(color).toLinearSpace();
    m.emissiveColor = m.albedoColor.scale(emission);
    m.roughness = 0.55;
    return m;
  };
  const base = mat("Arcade beacon base", "#49576c");
  const lit = mat("Live arcade target", "#5feeff", 2.1);
  const done = mat("Overloaded arcade target", "#e3ae5c", 0.8);
  const energy = mat("Pulse tool light", "#64e2ff", 4);
  const burst = mat("Arcade pulse bloom", "#96dfff", 2.3);
  const bolt = CreateCylinder(
    "Cyan pulse dash",
    { height: 1, diameter: 0.043, tessellation: 8 },
    scene,
  );
  const spark = CreateSphere("Brilliant target feedback", { diameter: 0.26, segments: 8 }, scene);
  bolt.parent = root;
  bolt.material = energy;
  const heading = Quaternion.Identity();
  bolt.rotationQuaternion = heading;
  bolt.isPickable = false;
  spark.parent = root;
  spark.material = burst;
  spark.isPickable = false;
  const markers = sites.map((b) => {
    const support = CreateBox(b.id + " mount", { width: 0.56, height: 0.86, depth: 0.45 }, scene);
    const light = CreateCylinder(
      b.id + " neon disk",
      { diameter: 0.6, height: 0.14, tessellation: 16 },
      scene,
    );
    support.parent = root;
    light.parent = root;
    support.material = base;
    light.material = lit;
    support.isPickable = light.isPickable = false;
    light.rotation.x = Math.PI * 0.5;
    light.rotation.y = b.yaw;
    return { b, support, light };
  });
  let last: Bolt | undefined;

  const draw = (origin: Vec2, t: number, hp: ReadonlyMap<string, number>) => {
    for (const { b, support, light } of markers) {
      const live = (hp.get(b.id) ?? 0) > 0;
      support.position.set(b.x - origin[0], b.yMin + 0.43, b.z - origin[1]);
      light.position.set(b.x - origin[0], b.yMin + 1.2, b.z - origin[1]);
      light.material = live ? lit : done;
      light.scaling.setAll(live ? 1 : 0.63);
    }
    const elapsed = last ? t - last.at : Infinity;
    bolt.setEnabled(!!last && elapsed >= 0 && elapsed < 0.2);
    spark.setEnabled(!!last && elapsed >= 0.11 && elapsed < 0.36);
    if (!last || elapsed < 0 || elapsed >= 0.36) return;
    const d = subtract(last.to, last.from),
      len = Math.hypot(...d),
      life = Math.max(0.035, Math.min(0.16, len * 0.012));
    if (len <= 1e-6) {
      bolt.setEnabled(false);
      return;
    }
    const now = Math.min(1, elapsed / life);
    const pos = offset(last.from, d, now);
    bolt.position.set(pos[0] - origin[0], pos[1], pos[2] - origin[1]);
    bolt.scaling.set(1, Math.min(0.82, len * 0.6), 1);
    Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, v3(d).scaleInPlace(1 / len), heading);
    spark.position.set(last.to[0] - origin[0], last.to[1], last.to[2] - origin[1]);
    spark.scaling.setAll(Math.max(0.12, (1 - (elapsed - 0.11) / 0.25) * 1.35));
  };
  return {
    emit(from: V, to: V, now: number) {
      last = { from, to, at: now };
    },
    reset() {
      last = undefined;
      bolt.setEnabled(false);
      spark.setEnabled(false);
    },
    draw,
    dispose() {
      root.dispose();
      for (const m of [base, lit, done, energy, burst]) m.dispose();
    },
  };
}
