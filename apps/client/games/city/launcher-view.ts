import { fallingStock } from "./collapse";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import type { Vec2, Vec3 } from "@scenurgy/contracts";
import type { DriveGround } from "../drive/contact";
import type { Rocket } from "./projectile";

/** @param camera - Borrowed right-handed City camera.
 * @param ground - Committed deck, queried only at emission.
 * @returns One disposable view. The camera prop is never registered as scene
 * stock. A fixed ring of chips shares two meshes and remains in world space
 * through rebases. The solver alone determines the authoritative opening. */
export function launcherView(camera: TargetCamera, ground: DriveGround) {
  const scene = camera.getScene();
  const materials: StandardMaterial[] = [];
  const finish = (name: string, hex: string, glow = 0.16) => {
    const m = new StandardMaterial(name, scene);
    const swatch = Color3.FromHexString(hex);
    m.diffuseColor = Color3.Lerp(swatch.toLinearSpace(), swatch, 0.42);
    m.emissiveColor = m.diffuseColor.scale(glow);
    m.specularColor.setAll(0.035);
    materials.push(m);
    return m;
  };
  const steel = finish("Parkerized steel", "#303738"),
    wood = finish("Bakelite", "#713716"),
    olive = finish("Olive casing", "#42492A"),
    brass = finish("Brass band", "#C69E48"),
    edge = finish("Machined edge", "#788180"),
    fire = finish("Rocket plume", "#FF941C", 2);
  const rig = new TransformNode("RPG", scene);
  rig.parent = camera;
  rig.rotation.y = 0.113;
  rig.rotation.x = 0.049;
  const round = new TransformNode("Reloadable round", scene);
  round.parent = rig;
  // Camera children look into -Z. Positive cylinder Y becomes the muzzle end.
  const tube = (
    parent: TransformNode,
    material: StandardMaterial,
    z: number,
    length: number,
    base: number,
    tip = base,
  ) => {
    const mesh = CreateCylinder(
      material.name,
      { height: length, diameterBottom: base, diameterTop: tip, tessellation: 18 },
      scene,
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.z = -z;
    mesh.parent = parent;
    mesh.material = material;
    mesh.isPickable = false;
  };
  tube(rig, steel, 0.42, 0.69, 0.115);
  tube(rig, wood, 0.26, 0.34, 0.132);
  for (const z of [0.14, 0.4, 0.52, 0.71]) tube(rig, steel, z, 0.032, 0.144);
  tube(rig, edge, 0.753, 0.026, 0.133);
  tube(round, olive, 0.87, 0.22, 0.085, 0.164);
  tube(round, brass, 0.98, 0.018, 0.166);
  tube(round, olive, 1.108, 0.24, 0.163, 0.032);
  tube(round, edge, 1.24, 0.032, 0.035);
  for (const x of [-0.025, 0.025]) {
    const sight = CreateBox("Sight", { width: 0.01, height: 0.072, depth: 0.018 }, scene);
    sight.parent = rig;
    sight.material = steel;
    sight.position.set(x, 0.083, -0.57);
    sight.isPickable = false;
  }
  // The sky occupies group zero and the city clears its depth in group one.
  // Reserve the final group for the sight, including inside tight corridors.
  const model = rig.getChildMeshes();
  for (const mesh of model) mesh.renderingGroupId = 2;
  const flare = CreateSphere("Impact flash", { segments: 5 }, scene);
  const tracer = CreateSphere("Rocket motor", { segments: 4, diameter: 0.17 }, scene);
  flare.material = tracer.material = fire;
  flare.isPickable = tracer.isPickable = false;
  const stone = CreateBox("Rubble", { size: 1 }, scene),
    glass = CreateBox("Shards", { size: 1 }, scene);
  stone.material = finish("Exposed aggregate", "#6F6C67", 0.48);
  glass.material = finish("Broken glazing", "#94D1DC", 0.48);
  glass.material.alpha = 0.74;
  for (const mesh of [flare, tracer, stone, glass]) mesh.renderingGroupId = 1;
  for (const m of [stone, glass]) {
    m.isVisible = false;
    m.isPickable = false;
  }
  const falling = fallingStock(ground);
  const slabs: ReturnType<typeof stone.createInstance>[] = [];
  const chips = Array.from({ length: 44 }, (_, i) => {
    const pane = i % 3 === 0;
    const mesh = (pane ? glass : stone).createInstance("Chip");
    mesh.isPickable = false;
    mesh.renderingGroupId = 1;
    mesh.setEnabled(false);
    return { mesh, pane, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, base: 0 };
  });
  let flash = 0,
    centre: Vec3 = [0, 0, 0],
    cursor = 0;
  rig.setEnabled(false);
  flare.setEnabled(false);
  tracer.setEnabled(false);
  return {
    falling,
    /** @returns Whether the camera prop shaders are ready for a real draw. */
    ready: () => model.every((mesh) => mesh.isReady()),
    /** @param at - Absolute impact. @param panes - Brittle panes released by the worker.
     * @returns Nothing. Alternate deposits use deterministic angular spacing. */
    burst(at: Vec3, panes: number) {
      centre = at;
      flash = 0.18;
      const base = ground.sample(at[0], at[2], at[1])?.y ?? at[1] - 4;
      for (let i = 0; i < 22; i++) {
        const chip = chips[cursor++ % chips.length];
        if (!chip || (chip.pane && !panes)) continue;
        const angle = cursor * 2.399963,
          energy = 2 + ((i * 7) % 11) * 0.55,
          size = 0.047 + (i % 6) * 0.023;
        [chip.x, chip.y, chip.z] = at;
        chip.base = base + size / 2;
        chip.vx = Math.cos(angle) * energy;
        chip.vz = Math.sin(angle) * energy;
        chip.vy = 1.6 + ((i * 3) % 7) * 0.96;
        chip.life = 1.9 + (i % 4) * 0.23;
        chip.mesh.scaling.set(size, chip.pane ? 0.008 : size * 0.68, size * 1.27);
      }
    },
    /** @param origin - Lease offset. @param dt - Simulated visual seconds.
     * @param armed - Camera prop visibility. @param reload - Remaining cooldown, seconds.
     * @param shot - Current moving projectile, if any. @returns Nothing. */
    draw(origin: Vec2, dt: number, armed: boolean, reload: number, shot?: Rocket) {
      rig.setEnabled(armed);
      round.setEnabled(reload < 0.24);
      rig.position.set(
        0.263,
        -0.205 - 0.085 * Math.sin(Math.min(1, reload / 1.15) * Math.PI),
        0.04 * Math.max(0, reload - 0.86),
      );
      tracer.setEnabled(!!shot);
      if (shot) fire.alpha = 1;
      if (shot)
        tracer.position.set(shot.point[0] - origin[0], shot.point[1], shot.point[2] - origin[1]);
      flare.setEnabled(flash > 0);
      if (flash > 0) {
        flare.position.set(centre[0] - origin[0], centre[1], centre[2] - origin[1]);
        flare.scaling.setAll(0.4 + 1.75 * (1 - flash / 0.18));
        fire.alpha = Math.min(1, flash * 9);
        flash -= dt;
      }
      falling.present(origin, (i, b, x, z, scale) => {
        const mesh = slabs[i] ?? (slabs[i] = stone.createInstance("Detached member"));
        mesh.isPickable = false;
        mesh.renderingGroupId = 1;
        mesh.setEnabled(scale > 0);
        if (!scale) return;
        mesh.position.set(x, b.y, z);
        mesh.rotation.set(b.pitch, b.yaw, b.roll);
        mesh.scaling.set(b.w * scale, b.h * scale, b.d * scale);
      });
      for (const b of chips) {
        if (b.life <= 0) continue;
        b.life -= dt;
        b.vy -= 9.81 * dt;
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        b.y += b.vy * dt;
        if (b.y < b.base && b.vy < 0) {
          b.y = b.base;
          b.vy *= -0.26;
          b.vx *= 0.61;
          b.vz *= 0.61;
        }
        b.mesh.position.set(b.x - origin[0], b.y, b.z - origin[1]);
        b.mesh.rotation.x += dt * b.vx * 2;
        b.mesh.rotation.z += dt * b.vz;
        b.mesh.setEnabled(b.life > 0);
      }
    },
    /** Dispose instances before their sources and keep the camera alive. */
    dispose() {
      for (const m of slabs) m.dispose();
      for (const b of chips) b.mesh.dispose();
      for (const node of [stone, glass, rig, flare, tracer]) node.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
