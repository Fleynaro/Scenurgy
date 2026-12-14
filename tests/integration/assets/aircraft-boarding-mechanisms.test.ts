import { expect, it } from "vitest";
import { applyPose } from "@scenurgy/asset-sdk";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import gallery from "@scenurgy/vehicles-pack/gallery";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";

const card = gallery.find(({ id }) => id === "civil-aircraft");
if (!card) throw Error("Missing installed aircraft");

function points(meshes: readonly GalleryMesh[], owners: ReadonlySet<string>): Map<string, Vec3[]> {
  const found = new Map<string, Vec3[]>();
  for (const m of meshes)
    for (const { part, firstIndex, indexCount } of m.surfaces ?? [
      { part: m.part, firstIndex: 0, indexCount: m.indices.length },
    ]) {
      if (!owners.has(part)) continue;
      const list = found.get(part) ?? [];
      for (const i of m.indices.subarray(firstIndex, firstIndex + indexCount))
        list.push([
          m.positions[3 * i] ?? NaN,
          m.positions[3 * i + 1] ?? NaN,
          m.positions[3 * i + 2] ?? NaN,
        ]);
      found.set(part, list);
    }
  return found;
}

it.each([
  ["hinged", "near"],
  ["sliding", "mid"],
  ["hatch", "far"],
  ["stairs", "near"],
])(
  "poses %s passenger exits, cargo hatch and ramp independently (%s)",
  async (style, lod) => {
    const params = {
      ...card.presets[0]?.values,
      doorStyle: style,
      doorSelection: "frontLeft",
      doors: 2,
      decks: 1,
      windows: 7,
      interior: "combi",
      cargoHatch: true,
      doorHandles: true,
      emergencyExits: 1,
      ramp: true,
      lod,
    };
    const base = await card.build({ ...params, doorOpen: 23, rampOpen: 11 });
    const open = await card.build({ ...params, doorSelection: "all", doorOpen: 69, rampOpen: 69 });
    const manifest = base.mechanisms;
    if (!manifest) throw Error("Missing actual mechanisms");
    const ramp = manifest.controls.find(({ id }) => id === "cargo-ramp");
    const cargo = manifest.controls.find(({ label }) => label.startsWith("Cargo hatch"));
    const opposite = manifest.controls.find(({ path }) => path?.[0] === "body.deck0.rightExit0");
    if (!ramp || !cargo) throw Error("Missing freighter openings");
    expect(cargo.initial).toBe(0);
    expect(ramp.initial).toBe(0.11);
    if (style === "stairs") expect(opposite).toBeUndefined();
    else expect(opposite?.initial).toBe(0);
    for (const control of [ramp, cargo, opposite]) {
      if (!control) continue;
      const state = createMechanismState(manifest);
      state.setTarget(control, 0.69, 0);
      const poses = state.poses(100);
      const own = new Set(control.outputs.map(({ part }) => part));
      const start = points(base.meshes, own),
        end = points(open.meshes, own);
      let displacement = 0;
      for (const part of own) {
        const pose = poses.find((p) => p.part === part);
        const before = start.get(part),
          after = end.get(part);
        if (!pose || !before || !after) throw Error("Missing authored stock");
        expect(before.length).toBe(after.length);
        // Fittings are rigid at runtime. The retained builder chooses a new
        // sweep frame for their square section after rotating its endpoints;
        // test both centres, while demanding exact skin and ramp vertices.
        const trims = part.endsWith(".handle") || part.endsWith(".locator");
        const centroid: [number, number, number] = [0, 0, 0];
        for (const [i, v] of before.entries()) {
          const b = after[i];
          if (!b) throw Error("Mismatched stock");
          const a = applyPose(v, { position: pose.translation, rotation: pose.rotation });
          centroid[0] += a[0] - b[0];
          centroid[1] += a[1] - b[1];
          centroid[2] += a[2] - b[2];
          if (!trims)
            expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), part).toBeLessThan(0.0001);
          displacement = Math.max(displacement, Math.hypot(v[0] - b[0], v[1] - b[1], v[2] - b[2]));
        }
        expect(Math.hypot(...centroid) / before.length, part).toBeLessThan(0.0001);
      }
      expect(displacement).toBeGreaterThan(0.2);
      expect(
        poses
          .filter(({ part }) => !own.has(part))
          .every(
            ({ translation, rotation }) => translation.every((x) => x === 0) && rotation[3] === 1,
          ),
      ).toBe(true);
    }
  },
  20000,
);
