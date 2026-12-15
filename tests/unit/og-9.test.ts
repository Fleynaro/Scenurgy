import { expect, test } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Scene } from "@babylonjs/core/scene";
import type { GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import { RigPlayer } from "../../apps/client/gallery/rendering/rig";
import { measure } from "../../apps/client/gallery/catalog";
import {
  buildOg9,
  describeOg9,
  og9Defaults,
  og9Gallery,
  og9Walk,
  type Og9Controls,
} from "@scenurgy/star-wars-pack/vehicles/og-9";

const footIds = [11, 23, 35, 47];
const phaseOffsets = [0.25, 0, 0.75, 0.5];
const pieces = (m: GalleryMesh) =>
  m.surfaces ?? [{ part: m.part, firstIndex: 0, indexCount: m.indices.length }];
test("the 55 original pivots, 41 weighted owners, four foot ports and leg stock persist at distance", async () => {
  const d = await describeOg9();
  expect(d.sourceNodes).toEqual([5, ...Array.from({ length: 54 }, (_, i) => 34 + i)]);
  expect(d.construction.supports.map((s) => s.part)).toEqual([
    "left.aft.foot",
    "left.fore.foot",
    "right.aft.foot",
    "right.fore.foot",
  ]);
  expect(d.construction.colliders).toHaveLength(23);
  for (const f of footIds) {
    expect(d.joints[f]?.parent).toBe(f - 1);
    expect(d.joints[f - 1]?.parent).toBe(f - 2);
    expect(d.joints[f - 2]?.parent).toBe(f - 3);
    expect(d.joints[f - 3]?.parent).toBe(f - 8);
    expect(d.joints[f + 1]?.parent).toBe(f - 8);
    expect(d.joints[f + 2]?.parent).toBe(f + 1);
  }
  let previous = Infinity,
    extent: readonly number[] | undefined;
  for (const level of [0, 1, 2]) {
    const m = await buildOg9(level, {}, "eco"),
      summary = measure(m),
      owned = new Set(m.meshes.flatMap((x) => pieces(x).map((s) => s.part)));
    console.info("OG-9 LOD", level, summary, "pieces", owned.size, "draws", m.meshes.length);
    expect(m.rig?.joints).toEqual(d.joints);
    expect(m.rig?.clips.map((c) => c.id)).toEqual(["walk", "idle"]);
    expect(m.meshes.length).toBeLessThanOrEqual(6);
    expect(summary.triangles).toBe(d.construction.lods[level]?.maxTriangles);
    expect(summary.triangles).toBeLessThan(previous);
    previous = summary.triangles;
    if (extent) expect(summary.size).toEqual(extent);
    extent = summary.size;
    expect(owned).toEqual(new Set(d.construction.lods[level]?.exactParts));
    for (const side of ["left", "right"])
      for (const end of ["fore", "aft"])
        for (const part of ["shaft", "damper", "sole", "rail", "rocker"]) {
          expect(owned.has([side, end, part].join("."))).toBe(true);
        }
    expect(owned.has("orb.shell")).toBe(true);
    expect(owned.has("orb.indicator")).toBe(true);
    const joints = new Set<number>();
    let blends = 0;
    for (const mesh of m.meshes) {
      const skin = mesh.skin;
      if (!skin) throw Error("Unbound piece");
      for (let j = 0; j < skin.indices.length; j++)
        if (Number(skin.weights[j]) > 0) {
          joints.add(Number(skin.indices[j]));
          if (j % 4) blends++;
        }
    }
    if (!level) {
      expect(summary.triangles).toBe(11754);
      expect(owned.size).toBe(273);
      expect(joints.size).toBe(41);
      expect(blends).toBeGreaterThan(1000);
    }
    for (const i of footIds) expect(joints.has(i)).toBe(true);
  }
}, 30000);
test("recipe, device ceiling, stable finish, independent buffers, invalid combinations", async () => {
  if (!og9Gallery.buildInspection) throw Error("No rig inspector");
  const values = { ...og9Defaults, lod: "near" };
  const a = await og9Gallery.buildInspection(values, "eco");
  const b = await og9Gallery.buildInspection(values, "hd");
  const c = await og9Gallery.buildInspection(values, "standard", { geometryQuality: "eco" });
  const d = await buildOg9(0, {}, "eco"),
    e = await buildOg9(0, { seed: 337 }, "eco");
  const map = (m: GalleryModel) => m.meshes.find((x) => x.material.endsWith(".enamel"))?.surfaceMap;
  expect(map(a)?.width).toBe(128);
  expect(map(b)?.width).toBe(512);
  expect(map(c)?.width).toBe(256);
  expect(measure(a).triangles).toBe(measure(b).triangles);
  expect(measure(c).triangles).toBeLessThan(measure(b).triangles);
  const aa = map(a)?.rgba,
    dd = map(d)?.rgba,
    ee = map(e)?.rgba;
  expect(aa).not.toBe(dd);
  expect(aa?.every((v, i) => dd?.[i] === v)).toBe(true);
  expect(aa?.some((v, i) => ee?.[i] !== v)).toBe(true);
  await expect(buildOg9(3)).rejects.toThrow();
  await expect(buildOg9(0, { swing: 0.26 })).rejects.toThrow();
  await expect(buildOg9(0, { width: 0 })).rejects.toThrow();
}, 30000);
test("motion is separately reusable and every clock wraps without a jump", async () => {
  const clip = await og9Walk({ period: 3.6, swing: 0.25 });
  expect(clip.tracks.length).toBe(33);
  expect(clip.duration).toBe(3.6);
  for (const t of clip.tracks) {
    const seconds = t.rotationTimes;
    if (!seconds) throw Error("Missing clock");
    expect(seconds[0]).toBe(0);
    expect(seconds.at(-1)).toBe(Math.fround(clip.duration));
    expect(seconds.every((n, j) => j === 0 || n > Number(seconds[j - 1]))).toBe(true);
    expect(t.rotations.slice(0, 4)).toEqual(t.rotations.slice(-4));
    if (t.translations) expect(t.translations.slice(0, 3)).toEqual(t.translations.slice(-3));
  }
});
/** @param level - Render distance. @param patch - Gait and proportion bounds.
 * Use actual Babylon skinning, not the IK equations, to check pad contact
 * during support and toe-off. Independent sample times exercise SLERP. */
async function gait(level: number, patch: Partial<Og9Controls>) {
  const p = { ...og9Defaults, ...patch };
  const model = await buildOg9(level, patch, "eco");
  if (!model.rig) throw Error("Missing OG-9 rig");
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    const draws = model.meshes
      .filter((m) => m.skin?.indices.some((v) => footIds.includes(v)))
      .map((source) => {
        const mesh = new Mesh(source.part, scene),
          data = new VertexData();
        data.positions = source.positions;
        data.indices = source.indices;
        data.normals = source.normals ?? null;
        data.applyToMesh(mesh, true);
        return { mesh, source };
      });
    const player = new RigPlayer(scene, model.rig, draws, () => undefined);
    try {
      let slip = 0,
        depth = 0,
        gap = 0,
        peak = 0;
      const lifted = new Set<number>();
      const check = (phase: number, clip: string | null) => {
        player.set({ clip, phase, playing: false });
        const floor = [Infinity, Infinity, Infinity, Infinity];
        for (const { mesh, source } of draws) {
          mesh.skeleton?.prepare(true);
          const data = mesh.getPositionData(true);
          if (!data) throw Error("No native skin data");
          for (let i = 0; i < data.length; i += 3) {
            const k = footIds.indexOf(Number(source.skin?.indices[(4 * i) / 3]));
            if (k < 0) continue;
            floor[k] = Math.min(Number(floor[k]), Number(data[i + 1]));
            const local = (phase + Number(phaseOffsets[k])) % 1;
            if (clip === "walk" && local > 1 - p.swing) continue;
            const dz = clip === "walk" ? p.stride * p.height * (0.5 * (1 - p.swing) - local) : 0;
            slip = Math.max(
              slip,
              Math.abs(Number(data[i]) - Number(source.positions[i])),
              Math.abs(Number(data[i + 2]) - Number(source.positions[i + 2]) - dz),
            );
          }
        }
        depth = Math.min(depth, ...floor);
        floor.forEach((y, i) => {
          if (y > 0.96 * p.lift * p.height) lifted.add(i);
        });
        peak = Math.max(peak, ...floor);
        // At most one foot may be out of support, even between keyframes.
        const ordered = floor.sort((a, b) => a - b);
        gap = Math.max(gap, Number(ordered[clip === "walk" ? 2 : 3]));
      };
      for (let s = 0; s <= 137; s++) check(s / 137, "walk");
      for (let i = 0; i < 4; i++) {
        check(i / 4, "walk");
        check((i + 1) / 4 - p.swing, "walk");
      }
      check(0.35, "idle");
      check(0.8, "idle");
      check(0, null);
      console.info("OG-9 contact", { level, slip, depth, gap, peak, legs: lifted.size });
      expect(lifted.size).toBe(4);
      expect(slip).toBeLessThan(0.001);
      expect(depth).toBeGreaterThan(-0.001);
      expect(gap).toBeLessThan(0.001);
      expect(peak).toBeLessThan(p.lift * p.height + 0.001);
    } finally {
      player.dispose();
    }
  } finally {
    engine.dispose();
  }
}
test.each([0, 1, 2])(
  "Babylon four-beat pad supports at LOD %i",
  async (level) => gait(level, {}),
  30000,
);
test(
  "wide geometry, low aspect, fast transfer",
  async () =>
    gait(1, {
      width: 1.13,
      length: 0.9,
      height: 10,
      swing: 0.16,
      stride: 0.34,
      lift: 0.081,
      sway: 0.021,
      bob: 0.012,
    }),
  30000,
);
test(
  "thin geometry, long aspect, contiguous swing",
  async () =>
    gait(2, {
      width: 0.9,
      length: 1.13,
      height: 4.8,
      swing: 0.25,
      stride: 0.1,
      lift: 0.02,
      sway: 0,
      bob: 0,
    }),
  30000,
);
