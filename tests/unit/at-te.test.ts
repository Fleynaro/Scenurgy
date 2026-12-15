import { expect, test } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { RigPlayer } from "../../apps/client/gallery/rendering/rig";
import { measure } from "../../apps/client/gallery/catalog";
import {
  atTeGallery,
  atTeDefaults,
  atTeWalk,
  buildAtTe,
  describeAtTe,
  originalAtTeAction,
} from "@scenurgy/star-wars-pack/vehicles/at-te";
import { probes, vertices } from "./at-te.probes";

test("preserve every Action sampler and the complete 20-second gait instead of looping just one leg", async () => {
  const source = await originalAtTeAction();
  const clip = await atTeWalk();
  expect(source.name).toBe("Action");
  expect(source.channels).toHaveLength(355);
  expect(source.channels.reduce((n, c) => n + c.times.length, 0)).toBe(150928);
  expect(clip.duration).toBe(20);
  expect(clip.id).toBe("walk");
  expect(clip.tracks).toHaveLength(121);
  expect(Math.max(...source.channels.map((c) => c.times.length))).toBe(500);
  for (const row of source.channels) {
    expect(row.interpolation).toBe("LINEAR");
    expect(row.times[0]).toBe(Math.fround(0.04));
    expect(row.times.at(-1)).toBe(20);
    if (row.path === "scale") {
      expect(row.values.every((x) => Math.abs(1 - x) < 2.1e-6)).toBe(true);
      continue;
    }
    const native = clip.tracks.find((t) => t.joint === row.joint);
    const t = row.path === "rotation" ? native?.rotationTimes : native?.translationTimes;
    if (!t) throw Error("Missing independent channel clock");
    expect(t[0]).toBe(0);
    expect(t.length).toBe(row.times.length + 1);
    expect(row.times.every((v, i) => t[i + 1] === v)).toBe(true);
    const values = row.path === "rotation" ? native?.rotations : native?.translations;
    if (!values) throw Error("Missing native span");
    const width = row.path === "rotation" ? 4 : 3;
    expect(values.subarray(0, width)).toEqual(values.subarray(width, width * 2));
  }
});

test("every triangle has an owner, calibrated bind skin and all six supports survive each LOD", async () => {
  const desc = await describeAtTe();
  expect(desc.supports).toHaveLength(6);
  let size: readonly number[] | undefined;
  let previous = Infinity,
    previousBytes = Infinity;
  for (const level of [0, 1, 2]) {
    const model = await buildAtTe(level, {}, "eco");
    const m = measure(model);
    if (size) expect(m.size).toEqual(size);
    size = m.size;
    console.info("AT-TE", level, m, model.meshes.length, desc.lods[level]?.exactParts.length);
    expect(m.triangles).toBeLessThan(previous);
    expect(m.bytes).toBeLessThan(previousBytes);
    if (level === 0) expect(m.triangles).toBe(60997);
    previous = m.triangles;
    previousBytes = m.bytes;
    expect(model.rig?.joints).toHaveLength(124);
    expect(model.meshes).toHaveLength(6);
    expect(m.triangles).toBe(desc.lods[level]?.maxTriangles);
    expect(desc.lods[level]?.ports).toEqual(desc.supports.map((s) => s.id));
    expect(model.rig?.clips[0]?.duration).toBe(20);
    const parts = new Set(
      model.meshes.flatMap((draw) => draw.surfaces?.map((s) => s.part) ?? [draw.part]),
    );
    expect(parts).toEqual(new Set(desc.lods[level]?.exactParts));
    const bound = new Set<number>();
    let mixed = 0;
    for (const draw of model.meshes) {
      const skin = draw.skin;
      if (!skin) throw Error("Rigid batch in AT-TE skin");
      for (let i = 0; i < skin.indices.length; i += 4) {
        bound.add(Number(skin.indices[i]));
        if (Number(skin.weights[i + 1]) > 0) mixed++;
      }
    }
    expect(mixed).toBeGreaterThan(0);
    for (const support of desc.supports) {
      const joint = model.rig?.joints.findIndex((j) => j.id === support.part);
      if (joint === undefined) throw Error("Missing foot");
      expect(bound.has(joint)).toBe(true);
      expect([...parts].some((part) => part.startsWith(support.part + ".sole"))).toBe(true);
    }
    expect(parts.has("Head.visor14") || parts.has("Head.visor103")).toBe(true);
  }
}, 30000);

test("Far keeps the original upper shell links and shared coatings", async () => {
  const witnesses = await Promise.all([buildAtTe(1, {}, "eco"), buildAtTe(2, {}, "eco")]);
  const upper = ["Turret.housing79", "Turret.housing221", "Turret.housing233"];
  for (const id of upper) {
    const samples = witnesses.map((model) => {
      for (const draw of model.meshes) {
        const part = draw.surfaces?.find((range) => range.part === id);
        const skin = draw.skin;
        if (!part || !skin) continue;
        // Compare the actual indexed surface and owner weights, not just
        // an ID that could be present on an empty or unskinned manifold.
        return Array.from(
          draw.indices.subarray(part.firstIndex, part.firstIndex + part.indexCount),
          (i) => [
            ...draw.positions.subarray(i * 3, i * 3 + 3),
            ...skin.indices.subarray(i * 4, i * 4 + 4),
            ...skin.weights.subarray(i * 4, i * 4 + 4),
          ],
        );
      }
      throw Error("Missing AT-TE upper connector: " + id);
    });
    expect(samples[1]).toEqual(samples[0]);
  }
});

test("separate motion, gallery builds, seeds, device cap and material tier are independently reproducible", async () => {
  const inspect = atTeGallery.buildInspection?.bind(atTeGallery);
  if (!inspect) throw Error("Missing procedural maps");
  const low = await inspect({ ...atTeDefaults, lod: "near" }, "eco", { geometryQuality: "eco" });
  const high = await buildAtTe(1, {}, "hd");
  const fresh = await buildAtTe(1, {}, "eco");
  const changed = await buildAtTe(1, { seed: 600, scale: 1.2 }, "eco");
  const coat = (model: typeof high) =>
    model.meshes.find((m) => m.material.endsWith(".armor"))?.surfaceMap;
  expect(measure(low).triangles).toBe(measure(high).triangles);
  expect(measure(changed).size[1]).toBeCloseTo(Number(measure(low).size[1]) * 1.2, 4);
  expect(coat(low)?.width).toBe(128);
  expect(coat(high)?.width).toBe(512);
  const a = coat(low)?.rgba,
    b = coat(fresh)?.rgba,
    c = coat(changed)?.rgba;
  if (!a || !b || !c) throw Error("Missing coating");
  expect(a).not.toBe(b);
  expect(a.every((x, i) => x === b[i])).toBe(true);
  expect(a.some((x, i) => x !== c[i])).toBe(true);
  expect(low.rig?.clips[0]?.tracks[0]?.rotations.buffer).not.toBe(
    high.rig?.clips[0]?.tracks[0]?.rotations.buffer,
  );
  await expect(buildAtTe(3)).rejects.toThrow();
  await expect(buildAtTe(0, { scale: 0 })).rejects.toThrow();
}, 30000);

test("Babylon reproduces both mesh objects, blended points and all six lifting feet across the original clock", async () => {
  const model = await buildAtTe(0, {}, "eco");
  if (!model.rig) throw Error("AT-TE has no skin");
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    const draws = model.meshes.map((source) => {
      const mesh = new Mesh(source.part, scene);
      const geometry = new VertexData();
      geometry.positions = source.positions;
      geometry.indices = source.indices;
      geometry.normals = source.normals ?? null;
      geometry.applyToMesh(mesh, true);
      return { source, mesh };
    });
    const player = new RigPlayer(scene, model.rig, draws, () => undefined);
    try {
      const skeleton = draws[0]?.mesh.skeleton;
      if (!skeleton) throw Error("Missing shared skeleton");
      expect(draws.every((d) => d.mesh.skeleton === skeleton)).toBe(true);
      const seek = (time: number) => {
        player.set({ clip: "walk", phase: time / 20, playing: false });
        skeleton.prepare(true);
      };
      // Independent value, not the same rotation conversion run twice:
      // the Python reference composes all original node TRS (including
      // tiny scale variation) and multiplies the source inverse bind.
      let maxPalette = 0,
        maxSkin = 0;
      const times = [...new Set(probes.map((p) => p[0]))];
      expect(times).toHaveLength(6);
      const moving = new Set<string>();
      for (const time of times) {
        seek(time);
        for (const [t, id, at, expected] of probes) {
          if (time !== t) continue;
          const bone = skeleton.bones.find((b) => b.name === id);
          if (!bone) throw Error("Missing joint " + id);
          const actual = Vector3.TransformCoordinates(
            Vector3.FromArray(at),
            bone.getAbsoluteInverseBindMatrix().multiply(bone.getFinalMatrix()),
          );
          maxPalette = Math.max(maxPalette, Vector3.Distance(actual, Vector3.FromArray(expected)));
        }
        const posed = draws.map(({ source, mesh }) => {
          const positions = mesh.getPositionData(true);
          if (!positions) throw Error("Missing deformed geometry");
          if (positions.some((v, i) => Math.abs(v - Number(source.positions[i])) > 0.0001))
            moving.add(source.material);
          return { source, positions };
        });
        for (const [t, point, joint, weight, expected] of vertices) {
          if (time !== t) continue;
          let found = false;
          for (const { source, positions } of posed) {
            const skin = source.skin;
            if (!skin) throw Error("Incomplete skin");
            const v = source.positions;
            for (let i = 0; i < v.length / 3; i++) {
              if (
                v[3 * i] !== point[0] ||
                v[3 * i + 1] !== point[1] ||
                v[3 * i + 2] !== point[2] ||
                skin.indices[4 * i] !== joint ||
                skin.weights[4 * i] !== weight
              )
                continue;
              const actual = Vector3.FromArray(positions, 3 * i);
              maxSkin = Math.max(maxSkin, Vector3.Distance(actual, Vector3.FromArray(expected)));
              found = true;
              break;
            }
            if (found) break;
          }
          expect(found).toBe(true);
        }
      }
      console.info("AT-TE independent residuals (metres)", {
        maxPalette,
        maxSkin,
        deformed: moving.size,
      });
      expect(moving.size).toBe(draws.length);
      expect(maxPalette).toBeLessThan(0.0001);
      expect(maxSkin).toBeLessThan(0.0001);
      const feet = skeleton.bones.filter((b) => b.name.endsWith("FootBottom"));
      expect(feet).toHaveLength(6);
      const samples = (time: number) => {
        seek(time);
        return feet.map((bone) => {
          const bind = model.rig?.joints.find((j) => j.id === bone.name);
          if (!bind) throw Error("Missing foot pivot");
          return bone.getFinalMatrix().getTranslation();
        });
      };
      const first = samples(0),
        clamp = samples(0.04),
        last = samples(20);
      const poses = Array.from({ length: 41 }, (_, i) => samples(i * 0.5));
      const lifts = feet.map((_, i) => {
        const heights = poses.map((frame) => Number(frame[i]?.y));
        return Math.max(...heights) - Math.min(...heights);
      });
      const gap = (frame: Vector3[]) =>
        Math.max(...frame.map((v, i) => Vector3.Distance(v, first[i] ?? Vector3.Zero())));
      console.info("AT-TE lifts and last-to-first step (metres)", lifts, gap(last));
      expect(gap(clamp)).toBeLessThan(0.00001);
      expect(gap(last)).toBeGreaterThan(0.001);
      expect(gap(last)).toBeLessThan(0.09);
      expect(Math.min(...lifts)).toBeGreaterThan(0.5);
      player.set({ phase: 0.999, playing: true });
      player.advance(0.04);
      expect(player.pose.phase).toBeCloseTo(0.001, 6);
    } finally {
      player.dispose();
    }
  } finally {
    engine.dispose();
  }
}, 30000);

test("small and large installations preserve the same measured gait in proportion to size", async () => {
  const little = await buildAtTe(2, { scale: 0.32, seed: 0, bandWidth: 0 }, "eco");
  const large = await buildAtTe(2, { scale: 2, seed: 65535, bandWidth: 1, repeat: 4 }, "eco");
  const near = measure(little),
    far = measure(large);
  expect(near.triangles).toBe(far.triangles);
  for (const [i, d] of near.size.entries()) expect(far.size[i]).toBeCloseTo(d * 6.25, 4);
  const joints = large.rig?.joints;
  if (!joints) throw Error("Missing large rig");
  for (const [i, j] of joints.entries()) {
    const a = little.rig?.joints[i];
    if (!a) throw Error("Missing small rig entry");
    expect(j.id).toBe(a.id);
    for (let axis = 0; axis < 3; axis++)
      expect(j.at[axis]).toBeCloseTo(Number(a.at[axis]) * 6.25, 5);
  }
  const tracks = large.rig.clips[0]?.tracks;
  if (!tracks) throw Error("Missing tracks");
  const feet = tracks.filter((t) => joints[t.joint]?.id.endsWith("Ankle.IK"));
  expect(feet).toHaveLength(6);
  for (const f of feet) {
    const small = little.rig?.clips[0]?.tracks.find((t) => t.joint === f.joint);
    const translations = f.translations;
    if (!translations || !small?.translations) throw Error("Missing source ankle clock");
    expect(translations.length).toBe(501 * 3);
    expect(
      translations.every((x, i) => Math.abs(x - Number(small.translations?.[i]) * 6.25) < 0.00001),
    ).toBe(true);
    // A period is established in the supplied curve, not inferred from the
    // number of legs. Compare matching 25-Hz samples over the entire clip.
    const error = (period: number) => {
      let n = 0;
      for (let i = 3; i < translations.length - period * 3; i++) {
        n = Math.max(n, Math.abs(Number(translations[i]) - Number(translations[i + period * 3])));
      }
      return n;
    };
    const middle = joints[f.joint]?.id.includes("Middle");
    const repeat = error(middle ? 125 : 100);
    const mismatch = error(middle ? 100 : 125);
    console.info("Ankle period", joints[f.joint]?.id, { repeat, mismatch });
    // Prove which rhythm is present, not bitwise repetition: the source
    // curves have subtle additional variation between individual steps.
    expect(repeat).toBeLessThan(mismatch * 0.05);
    expect(mismatch).toBeGreaterThan(0.5);
  }
}, 30000);
