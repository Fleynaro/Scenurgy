import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Scene } from "@babylonjs/core/scene";
import { faceChannels, defaults } from "@scenurgy/characters-pack";
import gallery from "@scenurgy/characters-pack/gallery";
import { studioStock } from "@scenurgy/characters-pack/studio-authoring";
import { atlas, Sculpt, inspectNative } from "@scenurgy/characters-pack/studio-native";
import { RigPlayer } from "../../apps/client/gallery/rendering/rig";
import { expect, it } from "vitest";

/** @param values - Source or packed stream. @param index - Expected sample.
 * @returns A present value, never a silent zero in a geometry assertion. */
function read<T>(values: ArrayLike<T>, index: number): T {
  const v = values[index];
  if (v === undefined) throw Error("Missing sample " + String(index));
  return v;
}

const native = gallery.find((card) => card.id === "human-native");
if (!native) throw Error("Missing native comparison card");
const card = native;

it("binds the whole cage by durable source IDs and keeps overlapping edit zones local", () => {
  const { bindings } = atlas();
  expect(bindings.length).toBe(10582);
  expect(new Set(bindings.flatMap((v) => v.groups)).size).toBe(102);
  expect(
    bindings.every(
      (v, id) =>
        v.id === id &&
        v.groups.length &&
        v.region &&
        Object.values(v.zones).every((k) => Number.isFinite(k) && k >= 0 && k < 1.000001),
    ),
  ).toBe(true);
  const tip = read(bindings, 8014);
  expect(tip.region).toBe("nose");
  expect(tip.zones.nose).toBeGreaterThan(0.8);
  const half = new Sculpt({ ...defaults, asymmetry: 0, femininity: 0.5 });
  const nose = new Sculpt({ ...half.p, noseTip: 1 });
  const arm = new Sculpt({ ...half.p, armSize: 1 });
  expect(nose.position(tip)[2] - half.position(tip)[2]).toBeGreaterThan(0.004);
  expect(arm.position(tip)).toEqual(half.position(tip));
  expect(
    bindings.some(
      (v) =>
        v.region === "leftUpperArm" && Math.abs(arm.position(v)[0] - half.position(v)[0]) > 0.004,
    ),
  ).toBe(true);
  expect(bindings.every((v) => v.zones.nose || nose.position(v)[2] === half.position(v)[2])).toBe(
    true,
  );
  for (const side of ["left", "right"]) {
    for (const region of [
      "Thumb",
      "Little",
      "Foot.hallux",
      "Foot.fifth",
      "Shin",
      "Socket",
      "Ear",
    ]) {
      expect(bindings.some((v) => v.region === side + region)).toBe(true);
    }
  }
});

it("retains closed oriented boundaries at every level without dropping a sculpt group", () => {
  for (const [lod, count] of [
    [0, 21160],
    [1, 12600],
    [2, 5300],
  ] as const) {
    const faces = atlas().faces(lod);
    expect(faces.length).toBe(count);
    expect(new Set(faces.map((t) => t.group)).size).toBe(102);
    const halfEdges = new Set<number>();
    for (const { corners } of faces) {
      for (const [j, a] of corners.entries()) {
        const b = read(corners, (j + 1) % 3);
        if (a === b || halfEdges.has(a * 65536 + b))
          throw Error("Degenerate or duplicate directed edge");
        halfEdges.add(a * 65536 + b);
      }
    }
    for (const key of halfEdges)
      if (!halfEdges.has((key % 65536) * 65536 + Math.floor(key / 65536))) throw Error("Open LOD");
  }
});

// Compare the uploaded triangle streams to the actual CC0 records, not
// another invocation of the code under test. Preserve cyclic orientation.
it.each(["male", "female"] as const)(
  "renders the unmodified %s cage and keeps paint seams closed through a genuine walk pose",
  async (sex) => {
    const stock = studioStock(sex);
    const lookup = new Map<string, number>();
    for (let i = 0; i < stock.positions.length; i += 3)
      lookup.set(stock.positions.subarray(i, i + 3).join(), i / 3);
    expect(lookup.size).toBe(10582);
    const expected = new Set<number>();
    const encode = (a: number, b: number, c: number) => a * 2 ** 32 + b * 65536 + c;
    for (let i = 0; i < stock.indices.length; i += 3)
      expected.add(
        encode(read(stock.indices, i), read(stock.indices, i + 1), read(stock.indices, i + 2)),
      );
    const built = await card.build(read(card.presets, sex === "male" ? 0 : 1).values);
    const rig = built.rig;
    if (!rig) throw Error("Unrigged Studio mesh");
    expect(rig.joints.length).toBe(61);
    const morphs = new Set(built.meshes.flatMap((m) => m.skin?.morphs.map((o) => o.channel) ?? []));
    expect(faceChannels.filter((channel) => !morphs.has(channel))).toEqual([]);
    const engine = new NullEngine(),
      scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    try {
      const draws = built.meshes.map((source) => {
        const mesh = new Mesh(source.part, scene);
        const data = new VertexData();
        data.positions = source.positions;
        data.normals = source.normals ?? null;
        data.indices = source.indices;
        data.applyToMesh(mesh, true);
        return { mesh, source };
      });
      const player = new RigPlayer(scene, rig, draws, () => {});
      const walk = rig.clips.find((c) => c.id === "walk");
      if (!walk) throw Error("Missing shared locomotion");
      player.set({ clip: walk.id, phase: 0.25, playing: false });
      const identity = new Map<number, string>(),
        active = new Set<number>();
      let travel = 0,
        copies = 0;
      for (const { mesh, source } of draws) {
        if (!["skin", "recess", "shirt", "pants"].includes(source.material.split(".").at(-1) ?? ""))
          continue;
        const { positions, skin, indices } = source;
        if (!skin) throw Error("Unbound mesh");
        mesh.skeleton?.prepare(true);
        const posed = mesh.getPositionData(true);
        if (!posed) throw Error("Missing Babylon deformation");
        const ids: number[] = [];
        for (let i = 0; i < positions.length / 3; i++) {
          const point = positions.subarray(3 * i, 3 * i + 3).join();
          const id = lookup.get(point);
          if (id === undefined) throw Error("Not a native vertex: " + point);
          ids.push(id);
          const weights = skin.weights.subarray(4 * i, 4 * i + 4);
          const joints = skin.indices.subarray(4 * i, 4 * i + 4);
          if (Math.abs(weights.reduce((s, k) => s + k, 0) - 1) > 1e-5)
            throw Error("Missing normalized binding");
          weights.forEach((w, j) => {
            if (w > 0) active.add(read(joints, j));
          });
          const key = [weights, joints, posed.slice(3 * i, 3 * i + 3)].join("/");
          if (identity.has(id)) {
            copies++;
            if (identity.get(id) !== key) throw Error("Split seam " + String(id));
          }
          identity.set(id, key);
          if (read(positions, 3 * i + 1) < 0.11)
            travel = Math.max(
              travel,
              Math.abs(read(posed, 3 * i + 2) - read(positions, 3 * i + 2)),
            );
        }
        for (let i = 0; i < indices.length; i += 3) {
          const corner = (k: number) => read(ids, read(indices, i + k));
          if (!expected.delete(encode(corner(0), corner(1), corner(2))))
            throw Error("Substituted or reversed native triangle");
        }
      }
      expect(identity.size).toBe(10582);
      expect(expected.size).toBe(0);
      expect(active.size).toBe(rig.joints.length);
      expect(copies).toBeGreaterThan(64);
      expect(travel).toBeGreaterThan(0.03);
      player.dispose();
    } finally {
      engine.dispose();
    }
  },
);

it.each(card.presets)(
  "builds $name at all levels under independent Gallery transfer budgets",
  async (preset) => {
    let previous = Infinity;
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build({ ...preset.values, lod });
      const triangles = model.meshes.reduce((count, m) => count + m.indices.length / 3, 0);
      expect(triangles).toBeLessThan(previous);
      expect(model.rig?.joints).toHaveLength(61);
      previous = triangles;
    }
  },
  30000,
);

it("explains actual local slider effects separately from skinning and expression deltas", () => {
  const inspect = inspectNative({ femininity: 0, asymmetry: 0 });
  const tip = inspect(8014),
    lid = inspect(7956);
  expect(tip.vertex.region).toBe("nose");
  expect(tip.sliders.map((o) => o.key)).toContain("noseTip");
  expect(tip.sliders.map((o) => o.key)).not.toContain("armLength");
  expect(lid.sliders.map((o) => o.key)).toContain("eyeOpening");
  expect(lid.expressions).toHaveProperty("eyeBlinkLeft");
  const lip = atlas().bindings.find((v) => v.region === "lowerLip" && Math.abs(v.male[0]) < 10);
  if (!lip) throw Error("Missing lower lip");
  expect(inspect(lip.id).sliders.map((o) => o.key)).toContain("lipVolume");
  expect(inspect(lip.id).expressions).toHaveProperty("jawOpen");
  expect(inspect(lip.id).weights).toEqual([["head", 1]]);
  expect(() => inspect(-1)).toThrow();
});
