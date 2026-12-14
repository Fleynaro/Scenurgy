import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { articles } from "@scenurgy/indoor-props-pack/technical";
import { expect, it } from "vitest";
import { applyPose, type GalleryModel } from "@scenurgy/asset-sdk";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { createMechanismState, type MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";

/** @param id - Installed technical card. @returns The same builder the Gallery can load. */
function installed(id: string) {
  const item = articles.find((a) => a.id === id);
  if (!item) throw Error("Missing " + id);
  return item;
}
const microwave = installed("microwave"),
  toolbox = installed("tool-case"),
  laptop = installed("laptop"),
  refrigerator = installed("refrigerator"),
  blender = installed("blender"),
  inkwell = installed("inkwell"),
  stapler = installed("stapler");

/** Ray along negative depth or height. Read exact moved triangles, not an
 * enclosing stock proxy. The interior must really become visible. */
function first(
  model: GalleryModel,
  poses: readonly MechanismPose[],
  axis: 1 | 2,
  X: number,
  V: number,
) {
  const index = new Map(poses.map((p) => [p.part, p]));
  const cross = axis === 1 ? 2 : 1;
  let depth = -Infinity,
    owner: string | undefined;
  for (const mesh of model.meshes) {
    for (const { part, firstIndex, indexCount } of mesh.surfaces ?? []) {
      const transform = index.get(part);
      const pt = (i: number): Vec3 => {
        const at = 3 * (mesh.indices[i] ?? NaN);
        const a: Vec3 = [
          mesh.positions[at] ?? NaN,
          mesh.positions[at + 1] ?? NaN,
          mesh.positions[at + 2] ?? NaN,
        ];
        return transform
          ? applyPose(a, { position: transform.translation, rotation: transform.rotation })
          : a;
      };
      for (let i = firstIndex; i < firstIndex + indexCount; i += 3) {
        const a = pt(i),
          b = pt(i + 1),
          c = pt(i + 2);
        const det = (b[0] - a[0]) * (c[cross] - a[cross]) - (c[0] - a[0]) * (b[cross] - a[cross]);
        if (Math.abs(det) < 1e-12) continue;
        const u = ((X - a[0]) * (c[cross] - a[cross]) - (V - a[cross]) * (c[0] - a[0])) / det;
        const v = ((b[0] - a[0]) * (V - a[cross]) - (b[cross] - a[cross]) * (X - a[0])) / det;
        const d = a[axis] + u * (b[axis] - a[axis]) + v * (c[axis] - a[axis]);
        if (u >= 0 && v >= 0 && u + v <= 1 && d > depth) {
          owner = part;
          depth = d;
        }
      }
    }
  }
  return owner;
}

it.each([0, 1, 2] as const)("opens a real microwave cavity and tool-case tray at LOD %d", (lod) => {
  for (const [asset, axis, point, opened, closed] of [
    [microwave, 2, [-0.061, 0.168], "case.back", "door.glass"],
    [toolbox, 1, [0.036, 0.041], "tray.foam", "body.lid"],
  ] as const) {
    const values = { ...asset.presets[0]?.values, lod, size: 1.12 };
    const m = asset.build(values);
    const native = asset.buildNative(values, lod);
    expect(native.mechanisms).toBeUndefined();
    expect(
      native.meshes.flatMap(({ surfaces }) => surfaces ?? []).some(({ part }) => part === opened),
    ).toBe(false);
    const manifest = m.mechanisms;
    validateMechanismManifest(manifest);
    const control = manifest.controls[0];
    if (!control) throw Error("Missing live actuator");
    expect(control.outputs.some(({ part }) => part === opened)).toBe(false);
    const state = createMechanismState(manifest);
    const [x, z] = point;
    expect(first(m, state.poses(0), axis, x, z)).toBe(closed);
    state.setTarget(control, 1, 0);
    expect(first(m, state.poses(48), axis, x, z)).toBe(opened);
    state.setTarget(control, 0, 50);
    expect(first(m, state.poses(100), axis, x, z)).toBe(closed);
  }
});

it.each([0, 1, 2] as const)(
  "exposes separate refrigerated doors and freezer liners at LOD %d",
  (lod) => {
    const settings = { ...refrigerator.presets[0]?.values, lod, doors: 2, drawers: 2 };
    const model = refrigerator.build(settings);
    const native = refrigerator.buildNative(settings, lod);
    expect(native.mechanisms).toBeUndefined();
    const manifest = model.mechanisms;
    validateMechanismManifest(manifest);
    const left = manifest.controls.find((c) => c.path?.[0] === "door0");
    const freezer = manifest.controls.find((c) => c.path?.[0] === "drawer1");
    if (!left || !freezer) throw Error("Missing real refrigerator mechanisms");
    expect(manifest.controls).toHaveLength(4);
    const state = createMechanismState(manifest);
    expect(first(model, state.poses(0), 2, -0.225, 1.333)).toBe("doors.leaf0.skin");
    expect(first(model, state.poses(0), 2, 0.225, 1.333)).toBe("doors.leaf1.skin");
    state.setTarget(left, 1, 0);
    expect(first(model, state.poses(48), 2, -0.225, 1.333)).toBe("cabinet.back");
    expect(first(model, state.poses(48), 2, 0.225, 1.333)).toBe("doors.leaf1.skin");
    expect(first(model, state.poses(48), 1, 0.031, 0.525)).toBeUndefined();
    state.setTarget(freezer, 1, 60);
    expect(first(model, state.poses(108), 1, 0.031, 0.525)).toBe("liners.tray1.bottom");
    const bottom = state.poses(108).find(({ part }) => part === "liners.tray0.bottom");
    expect(bottom?.translation).toEqual([0, 0, 0]);
  },
);

it.each([0, 1, 2] as const)(
  "closes a laptop onto its base without passing through the keys (LOD %d)",
  (lod) => {
    const settings = {
      ...laptop.presets[0]?.values,
      depth: 165,
      screenHeight: 300, // Fitted Gallery lid cannot extend beyond the base depth.
      thickness: 8,
      size: 1.71,
      lod,
    };
    const model = laptop.build(settings);
    const native = laptop.buildNative(settings, lod);
    expect(native.mechanisms).toBeUndefined();
    expect(Number(native.facts?.components)).toBeLessThan(Number(model.facts?.components));
    const manifest = model.mechanisms;
    validateMechanismManifest(manifest);
    const lid = manifest.controls[0];
    if (!lid) throw Error("Missing fitted notebook lid");
    expect(lid.initial).toBe(1);
    expect(lid.outputs.every(({ part }) => part.startsWith("lid."))).toBe(true);
    const state = createMechanismState(manifest);
    expect(first(model, state.poses(0), 1, 0.021, -0.04)?.startsWith("input.") ?? false).toBe(true);
    state.setTarget(lid, 0, 0);
    const closed = state.poses(48);
    expect(first(model, closed, 1, 0.021, -0.04)).toBe("lid.cover");
    expect(first(model, closed, 1, 0.022, 0.11)).toBe("lid.cover");
    for (const m of model.meshes)
      for (const { part, firstIndex, indexCount } of m.surfaces ?? []) {
        const pose = closed.find((c) => c.part === part);
        if (!pose) continue;
        let minY = Infinity,
          maxZ = -Infinity;
        for (const i of m.indices.subarray(firstIndex, firstIndex + indexCount)) {
          const v: Vec3 = [
            m.positions[3 * i] ?? NaN,
            m.positions[3 * i + 1] ?? NaN,
            m.positions[3 * i + 2] ?? NaN,
          ];
          const p = applyPose(v, { position: pose.translation, rotation: pose.rotation });
          minY = Math.min(minY, p[1]);
          maxZ = Math.max(maxZ, p[2]);
        }
        expect(minY).toBeGreaterThan(0.011 * settings.size); // Keys stop at 10.95 mm.
        expect(maxZ).toBeLessThan((settings.depth / 2000) * settings.size);
      }
    state.setTarget(lid, 1, 50);
    expect(first(model, state.poses(100), 1, 0.021, -0.04)?.startsWith("input.") ?? false).toBe(
      true,
    );
  },
);

it.each([0, 1, 2] as const)("removes and parks a real hollow blender cover at LOD %d", (lod) => {
  const values = { ...blender.presets[0]?.values, lod, size: 1.3 };
  const m = blender.build(values);
  const manifest = m.mechanisms;
  validateMechanismManifest(manifest);
  const cover = manifest.controls[0];
  if (!cover) throw Error("Missing cover");
  expect(cover.outputs.every(({ part }) => part === "jug.lid" || part === "jug.stopper")).toBe(
    true,
  );
  const state = createMechanismState(manifest);
  expect(first(m, state.poses(0), 1, 0.053, 0.007)).toBe("jug.lid");
  state.setTarget(cover, 1, 0);
  const lift = state.poses(5).find(({ part }) => part === "jug.lid")?.translation;
  expect(lift?.[0]).toBe(0);
  expect(lift?.[1]).toBeGreaterThan(0.02);
  const end = state.poses(48);
  expect(first(m, end, 1, 0.053, 0.007)).toBe("jug.floor");
  const shape = m.construction.parts.find(({ id }) => id === "jug.lid");
  if (!shape) throw Error("No fitted lid");
  const p = end.find(({ part }) => part === "jug.lid")?.translation;
  if (!p) throw Error("No parked lid");
  expect(first(m, end, 1, p[0] + 0.053, 0.007)).toBe("jug.lid");
  expect(shape.pose.position[1] + p[1]).toBeCloseTo((0.017 * values.size) / 2, 6);
  state.setTarget(cover, 0, 49);
  expect(first(m, state.poses(98), 1, 0.053, 0.007)).toBe("jug.lid");
  expect(blender.buildNative(values, lod).mechanisms).toBeUndefined();
});

it.each([0, 1, 2] as const)("opens the optional inkwell lid above real liquid at LOD %d", (lod) => {
  const values = { ...inkwell.presets[0]?.values, lod };
  const m = inkwell.build(values);
  const manifest = m.mechanisms;
  validateMechanismManifest(manifest);
  const lid = manifest.controls[0];
  if (!lid) throw Error("Missing lid fixture");
  expect(lid.outputs.map(({ part }) => part)).toEqual(["stopper.lid"]);
  const state = createMechanismState(manifest);
  expect(first(m, state.poses(0), 1, 0.005, 0.003)).toBe("stopper.lid");
  state.setTarget(lid, 1, 0);
  expect(first(m, state.poses(48), 1, 0.005, 0.003)).toBe("ink.pool");
  expect(inkwell.build({ ...values, lid: 0 }).mechanisms).toBeUndefined();
});

it.each([0, 1, 2] as const)(
  "brings the actual stapler magazine to the anvil without penetration, LOD %d",
  (lod) => {
    const values = { ...stapler.presets[0]?.values, lod, length: 181 };
    const m = stapler.build(values);
    const manifest = m.mechanisms;
    validateMechanismManifest(manifest);
    const press = manifest.controls[0];
    if (!press) throw Error("Missing press");
    expect(press.outputs.some(({ part }) => part === "feed.magazine")).toBe(true);
    expect(
      press.outputs.every(({ part }) => !part.startsWith("base.") && !part.startsWith("hinge.")),
    ).toBe(true);
    const state = createMechanismState(manifest);
    state.setTarget(press, 1, 0);
    const pose = state.poses(48).find(({ part }) => part === "feed.magazine");
    if (!pose) throw Error("Missing feed");
    let lowest = Infinity,
      before = Infinity;
    for (const d of m.meshes)
      for (const range of d.surfaces ?? []) {
        if (range.part !== "feed.magazine") continue;
        for (const k of d.indices.subarray(range.firstIndex, range.firstIndex + range.indexCount)) {
          const p: Vec3 = [
            d.positions[3 * k] ?? NaN,
            d.positions[3 * k + 1] ?? NaN,
            d.positions[3 * k + 2] ?? NaN,
          ];
          before = Math.min(before, p[1]);
          lowest = Math.min(
            lowest,
            applyPose(p, { position: pose.translation, rotation: pose.rotation })[1],
          );
        }
      }
    expect(before - lowest).toBeGreaterThan(0.019);
    expect(lowest - 0.0155).toBeGreaterThan(0.0002);
    expect(lowest - 0.0155).toBeLessThan(0.0015);
  },
);

it.each([0, 1, 2] as const)(
  "exposes a real drum or oven, with independent pull-outs at LOD %d",
  (lod) => {
    for (const id of ["washing-machine", "cooker"]) {
      const item = installed(id);
      const washer = id === "washing-machine";
      const dimensions = washer
        ? { plinth: 97, diameter: 640, rim: 9, handle: 39 }
        : { drawer: 219, dialCount: 7 };
      const h = 650,
        size = 1.35,
        w = 470,
        d = 476;
      const model = bindMechanisms(
        item.build({
          ...item.presets[0]?.values,
          ...dimensions,
          width: w,
          height: h,
          depth: d,
          size,
          lod,
        }),
      );
      const manifest = model.mechanisms;
      validateMechanismManifest(manifest);
      const door = manifest.controls.find((c) => c.path?.[0] === (washer ? "porthole" : "oven"));
      const tray = manifest.controls.find((c) => c.path?.[0] === "drawer");
      if (!door || !tray) throw Error("Missing moving stock");
      expect(item.buildNative({}, lod).mechanisms).toBeUndefined();
      expect(manifest.controls).toHaveLength(washer || lod !== 0 ? 2 : 9);
      const state = createMechanismState(manifest);
      const y = washer ? (97 + h * 0.81) / 2 : h * 0.058 + 219 + (h * 0.8 - 219) * 0.5;
      const middle = (y * size) / 1000;
      const hit = (t: number) => first(model, state.poses(t), 2, 0.009, middle);
      expect(hit(0)).toBe(washer ? "door.glass" : "oven.window");
      state.setTarget(door, 1, 0);
      expect(hit(52)).toBe(washer ? "cabinet.back" : "case.back");
      const front = washer ? "drawer.front" : "drawer.panel";
      const dx = ((washer ? -w * 0.326 : 0) * size) / 1000;
      const dy = ((washer ? h * 0.904 : h * 0.041 + 219 / 2) * size) / 1000;
      expect(first(model, state.poses(52), 2, dx, dy)).toBe(
        washer && lod !== 2 ? "drawer.recess" : front,
      );
      state.setTarget(tray, 1, 55);
      const extended = state.poses(110);
      expect(hit(110)).toBe(washer ? "cabinet.back" : "case.back");
      expect(extended.find((p) => p.part === front)?.translation[2]).toBeGreaterThan(0.3);
      expect(extended.find((p) => p.part === "drawer.tray")?.translation).toEqual(
        extended.find((p) => p.part === front)?.translation,
      );
      state.setTarget(door, 0, 111);
      expect(hit(164)).toBe(washer ? "door.glass" : "oven.window");
      expect(first(model, state.poses(164), 1, dx, ((d / 2 + 104) * size) / 1000)).toBe(
        "drawer.tray",
      );
      if (!washer) {
        expect(model.lightControls?.[0]?.initial).toBe(0);
        expect(model.lightControls?.[0]?.lens).toBe("liner.light");
        expect(model.stage?.lights?.[0]?.intensity).toBeGreaterThan(0);
        for (const drawer of [0, 1, 21, 22]) {
          const variant = item.build({ ...item.presets[0]?.values, lod, drawer });
          expect(variant.mechanisms?.controls.some((c) => c.path?.[0] === "drawer")).toBe(
            drawer === 22,
          );
        }
      }
    }
  },
);
