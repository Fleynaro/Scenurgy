import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Scene } from "@babylonjs/core/scene";
import { faceChannels, defaults } from "@scenurgy/characters-deprecated-pack";
import gallery from "@scenurgy/characters-deprecated-pack/gallery";
import { studioStock } from "@scenurgy/characters-deprecated-pack/studio-authoring";
import { atlas, Sculpt, drape, inspectNative } from "@scenurgy/characters-deprecated-pack/studio-native";
import {
  resolveSpecies,
  speciesParameters,
  mixFields,
  speciesIds,
} from "@scenurgy/characters-deprecated-pack/species";
import { checkedValues, measure } from "../../apps/client/gallery/catalog";
import { RigPlayer } from "../../apps/client/gallery/rendering/rig";
import { expect, it } from "vitest";

/** @param values - Source or packed stream. @param index - Expected sample.
 * @returns A present value, never a silent zero in a geometry assertion. */
function read<T>(values: ArrayLike<T>, index: number): T {
  const v = values[index];
  if (v === undefined) throw Error("Missing sample " + String(index));
  return v;
}

const native = gallery.find((card) => card.id === "human");
if (!native) throw Error("Missing default Studio Human");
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
/** @param input - A preset in Gallery transport form.
 * @returns Its geometric driver without graphics settings. */
function sculpt(input: (typeof card.presets)[number]["values"]) {
  const { lod, ...recipe } = input;
  if (!lod) throw Error("Missing LOD");
  return new Sculpt(resolveSpecies(speciesParameters(recipe)));
}

it.each(["male", "female", "hybrid"] as const)(
  "renders the %s cage and keeps paint seams closed through a genuine walk pose",
  async (sex) => {
    const preset = read(card.presets, sex === "male" ? 0 : sex === "female" ? 1 : 17);
    const stock = studioStock(sex === "hybrid" ? "female" : sex);
    const shape = sculpt(preset.values);
    const cage =
      sex === "hybrid"
        ? new Float32Array(atlas().bindings.flatMap((v) => shape.position(v)))
        : stock.positions;
    const lookup = new Map<string, number>();
    for (let i = 0; i < cage.length; i += 3) lookup.set(cage.subarray(i, i + 3).join(), i / 3);
    expect(lookup.size).toBe(10582);
    const expected = new Set<number>();
    const encode = (a: number, b: number, c: number) => a * 2 ** 32 + b * 65536 + c;
    for (let i = 0; i < stock.indices.length; i += 3)
      expected.add(
        encode(read(stock.indices, i), read(stock.indices, i + 1), read(stock.indices, i + 2)),
      );
    const built = await card.build(checkedValues(card, preset.values));
    if (sex === "hybrid") {
      const tusks = built.meshes.filter((m) => m.material.endsWith(".enamel"));
      expect(tusks.length).toBeGreaterThan(0);
      expect(tusks.every((m) => m.skin?.morphs.some((o) => o.channel === "jawOpen"))).toBe(true);
    }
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
      const model = await card.build(checkedValues(card, { ...preset.values, lod }));
      const { triangles } = measure(model);
      expect(model.rig?.channels).toHaveLength(52);
      expect(triangles).toBeLessThan(previous);
      expect(model.rig?.joints).toHaveLength(
        (sculpt(preset.values).traits?.tail ?? 0) >= 0.005 ? 65 : 61,
      );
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

it("keeps six portraits distinct even with the same base, stature and pigments", () => {
  const landmarks = [8014, 7976, 7956, 1823, 6956];
  const faces = card.presets.slice(5, 11).map(({ values }) => {
    const fit = sculpt({
      ...values,
      femininity: 0.5,
      height: 1.76,
      skinColor: 0x995535,
      eyeColor: 0x654429,
    });
    return landmarks.flatMap((id) => fit.position(read(atlas().bindings, id)));
  });
  expect(faces).toHaveLength(6);
  for (const [i, a] of faces.entries())
    for (const b of faces.slice(i + 1))
      expect(Math.hypot(...a.map((x, j) => x - read(b, j)))).toBeGreaterThan(0.002);
});

it("blends native ear coordinates continuously without a hidden replacement ear", () => {
  const tip = atlas().bindings.reduce((a, b) =>
    (a.zones.helix ?? 0) > (b.zones.helix ?? 0) ? a : b,
  );
  const sample = (highElf: number, pointedEars = 0.5) =>
    inspectNative({ highElf, pointedEars, bodyBlend: 0 })(tip.id);
  const base = sample(0),
    half = sample(0.5),
    full = sample(1);
  expect(full.position[1] - base.position[1]).toBeGreaterThan(0.02);
  expect(half.position[1]).toBeCloseTo((base.position[1] + full.position[1]) / 2, 7);
  expect(sample(1, 0).position).toEqual(base.position);
  expect(half.sliders.map((s) => s.key)).toContain("pointedEars");
  const high = inspectNative({ catEars: 1 })(tip.id);
  expect(high.position[1] - base.position[1]).toBeGreaterThan(0.05);
  expect(high.sliders.map((s) => s.key)).toContain("catEars");
  const pad = atlas().bindings.find((v) => (v.zones.whiskerPad ?? 0) > 0.85);
  if (!pad) throw Error("Missing whisker pad");
  const edits = inspectNative({ lynx: 0.5 })(pad.id).sliders.map((s) => s.key);
  expect(edits).toContain("feline");
  expect(edits).toContain("reptile");
});

it("normalizes overweight ancestry and decouples pigment from actual drawn geometry", async () => {
  const preset = read(card.presets, 17).values;
  const pair = (mix: number, paletteBlend: number) =>
    card.build(checkedValues(card, { ...preset, ashElf: mix, orc: mix, paletteBlend }));
  const a = await pair(0.5, 1),
    b = await pair(0.9, 1),
    c = await pair(0.5, 0);
  expect(a.meshes.length).toBe(b.meshes.length);
  expect(a.meshes.length).toBe(c.meshes.length);
  for (const [i, m] of a.meshes.entries()) {
    for (const candidate of [b, c]) {
      const p = read(candidate.meshes, i).positions;
      expect(p.length === m.positions.length && p.every((x, j) => x === m.positions[j])).toBe(true);
    }
  }
  const dye = (model: typeof a) => model.meshes.map((m) => m.color);
  expect(dye(a)).toEqual(dye(b));
  expect(dye(a)).not.toEqual(dye(c));
}, 20000);

// Compare each face with the same point on the untreated male/female blend.
// Testing only the index order would miss a folded eyelid under the brow.
it("keeps all edited Near cages facing their own source normals", () => {
  const { bindings, faces } = atlas();
  const cross = (a: readonly number[], b: readonly number[], c: readonly number[]) => {
    const x = read(b, 0) - read(a, 0),
      y = read(b, 1) - read(a, 1),
      z = read(b, 2) - read(a, 2);
    const i = read(c, 0) - read(a, 0),
      j = read(c, 1) - read(a, 1),
      k = read(c, 2) - read(a, 2);
    return [y * k - z * j, z * i - x * k, x * j - y * i] as const;
  };
  const dressTests = card.presets
    .filter(({ values }) => ["bomber", "suit", "dressShirt", "jacket"].includes(String(values.top)))
    .flatMap(({ name, values }) =>
      [0, 1].flatMap((femininity) =>
        [0, 1].map((fit) => ({
          name: name + "/" + String(femininity) + "/" + String(fit),
          values: { ...values, femininity, fit },
        })),
      ),
    );
  for (const { name, values } of [...card.presets, ...dressTests]) {
    const fit = sculpt(values);
    const rest = bindings.map((v) => fit.reference(v)),
      edited = bindings.map((v) => drape(fit, v));
    for (const {
      corners: [a, b, c],
      region,
    } of faces(0)) {
      const [x, y, z] = cross(read(rest, a), read(rest, b), read(rest, c)),
        [i, j, k] = cross(read(edited, a), read(edited, b), read(edited, c));
      if (!(x * i + y * j + z * k > 0)) throw Error([name, region, a, b, c].join("/"));
    }
  }
}, 20000);

it("keeps the individual crown surfaces editable, including when a hybrid is simplified", async () => {
  const values = read(card.presets, 20).values;
  const parts = async (gain: number) => {
    const model = await card.build(
      checkedValues(card, {
        ...values,
        lod: "far",
        spikes: gain,
        crest: gain,
        horns: gain,
        antennae: gain,
        tendrils: gain,
      }),
    );
    return new Set(model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? []));
  };
  const active = await parts(1),
    inactive = await parts(0);
  for (const id of [
    "horn.left",
    "horn.right.sheath",
    "tendril.left",
    "antenna.right.bulb",
    "spike.left.3",
    "crest.ray.5",
  ]) {
    expect(active.has(id), id).toBe(true);
    expect(inactive.has(id), id).toBe(false);
  }
  const tip = atlas().bindings.reduce((a, b) =>
    (a.zones.auricle ?? 0) > (b.zones.auricle ?? 0) ? a : b,
  );
  expect(inspectNative({ orchid: 1 })(tip.id).sliders.map((s) => s.key)).toContain("finEars");
}, 15000);

it("retains the real tail chain and drives it with the shared walk clip", async () => {
  const values = read(card.presets, 27).values;
  const near = await card.build(checkedValues(card, { ...values, lod: "near" }));
  const far = await card.build(checkedValues(card, { ...values, lod: "far" }));
  const none = await card.build(
    checkedValues(card, { ...values, lod: "far", tail: 0, tailFin: 1 }),
  );
  const rig = near.rig;
  if (!rig) throw Error("Missing native tail rig");
  expect(rig.joints).toEqual(far.rig?.joints);
  expect(rig.joints.slice(-4).map((j) => j.id)).toEqual(["tail1", "tail2", "tail3", "tail4"]);
  expect(rig.clips.find((c) => c.id === "walk")?.tracks.some((t) => t.joint === 64)).toBe(true);
  expect(none.rig?.joints).toHaveLength(61);
  const parts = (model: typeof near) =>
    new Set(model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? []));
  for (const id of ["tail", "tail.fin.upper", "tail.fin.lower"]) {
    expect(parts(near).has(id), id).toBe(true);
    expect(parts(far).has(id), id).toBe(true);
    expect(parts(none).has(id), id).toBe(false);
  }
  expect(parts(far).has("dorsalFin")).toBe(true);
  const engine = new NullEngine(),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  try {
    const draws = near.meshes.map((source) => {
      const mesh = new Mesh(source.part, scene);
      const data = new VertexData();
      data.positions = source.positions;
      data.normals = source.normals ?? null;
      data.indices = source.indices;
      data.applyToMesh(mesh, true);
      return { mesh, source };
    });
    const player = new RigPlayer(scene, rig, draws, () => {});
    player.set({ clip: "walk", phase: 0.25, playing: false });
    const active = new Set<number>();
    let travel = 0;
    for (const { mesh, source } of draws) {
      const { skin, positions } = source;
      if (!skin) continue;
      mesh.skeleton?.prepare(true);
      const posed = mesh.getPositionData(true);
      if (!posed) throw Error("Missing tail deformation");
      for (let i = 0; i < skin.indices.length; i++) {
        const joint = read(skin.indices, i);
        if (joint < 61 || read(skin.weights, i) < 0.1) continue;
        active.add(joint);
        const k = Math.floor(i / 4) * 3;
        travel = Math.max(
          travel,
          Math.hypot(...[0, 1, 2].map((j) => read(posed, k + j) - read(positions, k + j))),
        );
      }
    }
    expect([...active].sort()).toEqual([61, 62, 63, 64]);
    expect(travel).toBeGreaterThan(0.005);
    player.dispose();
  } finally {
    engine.dispose();
  }
}, 20000);

it("fits claws, coat and barbels on both neutral references; covered limbs omit the fringe", async () => {
  for (const femininity of [0, 1]) {
    const base = read(card.presets, 0).values;
    const parts = async (covered: boolean) => {
      const model = await card.build(
        checkedValues(card, {
          ...base,
          femininity,
          claws: 1,
          fur: 1,
          scales: 1,
          barbels: 1,
          top: covered ? "longSleeve" : "tee",
          bottom: covered ? "trousers" : "shorts",
        }),
      );
      return new Set(model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? []));
    };
    const bare = await parts(false),
      dressed = await parts(true);
    expect([...bare].filter((id) => id.endsWith(".claw"))).toHaveLength(20);
    for (const side of ["left", "right"]) {
      expect(bare.has(side + "Thumb.claw")).toBe(true);
      expect(bare.has(side + "Foot.hallux.claw")).toBe(true);
      expect(bare.has("barbel." + side + ".inner")).toBe(true);
      expect(bare.has("barbel." + side + ".outer")).toBe(true);
      for (const item of ["Forearm.tuft1", "Shin.scute1"]) {
        expect(bare.has(side + item), item).toBe(true);
        expect(dressed.has(side + item), item).toBe(false);
      }
    }
  }
}, 20000);

it("shares the entire Species control schema and wires every source profile as an editable preset", () => {
  const fields = new Set(card.fields.map((f) => f.key));
  expect(card.fields).toHaveLength(143);
  const standard = gallery.find((c) => c.id === "human-procedural");
  if (!standard) throw Error("No primary Human reference");
  for (const { key } of standard.fields) expect(fields.has(key), key).toBe(true);
  for (const { key } of mixFields) expect(fields.has(key), key).toBe(true);
  for (const id of speciesIds) {
    const profile = card.presets.find(({ values }) => values[id] === 1);
    expect(profile, id).toBeDefined();
  }
});
it("has facial relief without a palette change and reuses the ruff and whisker surfaces", async () => {
  const lynx = read(card.presets, 36).values;
  const parts = async (g: number, lod: string) => {
    const model = await card.build(
      checkedValues(card, { ...lynx, lod, paletteBlend: 0, feline: g, fur: g }),
    );
    return new Set(model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? []));
  };
  const full = await parts(1, "near"),
    far = await parts(1, "far"),
    hidden = await parts(0, "near");
  for (const side of ["left", "right"]) {
    for (const id of ["ruff." + side + ".0", "whisker." + side + ".0"]) {
      expect(full.has(id), id).toBe(true);
      expect(hidden.has(id), id).toBe(false);
    }
    expect(far.has("ruff." + side + ".0")).toBe(true);
    expect(far.has("whisker." + side + ".0")).toBe(false);
  }
}, 15000);

it("binds grooming to the live Studio head on all LODs without replacing the mouth", async () => {
  // Exercise each preset-independent cut with varying length/body,
  // including bare scalp and explicit lip choice, not just the defaults.
  const pairs = [
    ["none", "handlebar", "diamonds"],
    ["stubble", "auto", "festival"],
    ["goatee", "pencil", "chevrons"],
    ["boxed", "walrus", "stars"],
    ["full", "horseshoe", "lightning"],
    ["pointed", "chevron", "stripes"],
    ["chinstrap", "none", "stars"],
    ["moustache", "auto", "festival"],
  ] as const;
  for (const [i, [beard, moustache, facePaint]] of pairs.entries()) {
    const left = i % 2 === 0;
    const recipe = {
      ...read(card.presets, 0).values,
      hair: "bald",
      femininity: i % 2,
      beard,
      moustache,
      facePaint,
      paintSide: left ? "left" : "right",
      beardLength: Math.round((i * 100) / 7) / 100,
      mouthHeight: i % 2,
      mouthWidth: 1 - (i % 2),
      paintHeight: i % 2,
      paintScale: 1 - (i % 2),
    };
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build(checkedValues(card, { ...recipe, lod }));
      const names = new Set(
        model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]),
      );
      expect(names.has("beard"), beard).toBe(beard !== "none" && beard !== "moustache");
      expect(names.has("moustache"), moustache).toBe(moustache !== "none");
      expect(names.has("upperLip")).toBe(true);
      const marks = [...names].filter((name) => name.startsWith("paint."));
      expect(marks.length, facePaint).toBeGreaterThan(0);
      expect(marks.every((name) => name.startsWith(left ? "paint.left." : "paint.right."))).toBe(
        true,
      );
      const dye = model.meshes.find((m) => m.material.endsWith(".pigment"));
      expect(dye?.skin?.morphs.length, facePaint).toBeGreaterThan(0);
      const facial = model.meshes.find(
        (m) =>
          m.part === "beard" ||
          m.part === "moustache" ||
          m.surfaces?.some((s) => s.part === "beard" || s.part === "moustache"),
      );
      expect(
        facial?.skin?.morphs.some((row) => row.channel.startsWith("mouth")),
        beard,
      ).toBe(true);
    }
  }
}, 60000);

it("plants each shoe on both native ankle supports without an extra foot, and keeps finger articulation", async () => {
  for (const [i, shoes] of ["sneakers", "highTops", "boots", "oxfords"].entries()) {
    const full = i >= 2;
    const recipe = {
      ...read(card.presets, i % 2).values,
      shoes,
      footSize: i % 2,
      legLength: 1 - (i % 2),
      gloves: full ? "full" : "fingerless",
      claws: 1,
    };
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build(checkedValues(card, { ...recipe, lod }));
      const names = new Set(
        model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]),
      );
      const sole = model.meshes.find((m) => m.material.endsWith(".sole"));
      const glove = model.meshes.find((m) => m.material.endsWith(".glove"));
      if (!sole?.skin || !glove?.skin || !model.rig) throw Error("Missing bound shoes or gloves");
      const used = new Set<string>();
      for (const [idx, weight] of glove.skin.weights.entries()) {
        if (weight > 0) used.add(read(model.rig.joints, read(glove.skin.indices, idx)).id);
      }
      for (const side of ["left", "right"]) {
        const id = side + "Foot";
        expect(names.has(id + ".shoe.binding")).toBe(true);
        expect(names.has(id + ".hallux")).toBe(false);
        expect(names.has(id + ".shoe.collar")).toBe(shoes === "highTops" || shoes === "boots");
        expect(names.has(id + ".shoe.welt")).toBe(shoes === "oxfords");
        expect(names.has(side + "Index.wrap")).toBe(!full);
        expect(used.has(side + "Hand")).toBe(true);
        expect(used.has(side + "Index3")).toBe(full);
        const anchor = model.rig.joints.find((j) => j.id === id)?.at;
        if (!anchor) throw Error("Native foot support lost");
        let gap = Infinity,
          low = Infinity;
        for (let k = 0; k < sole.positions.length; k += 3) {
          const y = read(sole.positions, k + 1);
          low = Math.min(low, y);
          gap = Math.min(
            gap,
            Math.hypot(
              read(sole.positions, k) - anchor[0],
              y,
              read(sole.positions, k + 2) - anchor[2],
            ),
          );
        }
        expect(low).toBeGreaterThanOrEqual(0);
        expect(gap).toBeLessThan(1e-6);
      }
    }
  }
}, 40000);

it("fits working front patterns to the edited chart, not only new dyes", async () => {
  const sample = async (id: number, patch: Record<string, string | number> = {}) => {
    const model = await card.build(
      checkedValues(card, { ...read(card.presets, id).values, ...patch }),
    );
    const names = new Set(model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]));
    return { model, names };
  };
  const { model, names } = await sample(49);
  for (const part of [
    "top.shirt",
    "top.tie",
    "top.tie.knot",
    "top.leftLapel",
    "top.breastPocket",
    "top.leftPocket.flap",
  ])
    expect(names.has(part), part).toBe(true);
  const other = await sample(49, { neckwear: "none", fit: 0.96 });
  expect(other.names.has("top.tie")).toBe(false);
  const cloth = (m: typeof model) => m.meshes.find((s) => s.material.endsWith(".shirt"))?.positions;
  expect(cloth(model)?.length).toBeGreaterThan(800);
  expect(cloth(other.model)).not.toEqual(cloth(model));
  expect(other.model.rig?.joints).toEqual(model.rig?.joints);
  const { names: shirt } = await sample(50, { neckwear: "tie" });
  expect(shirt.has("top.tie")).toBe(true);
  expect(shirt.has("top.leftLapel")).toBe(false);
  const jacket = await sample(51),
    bomber = await sample(51, { top: "bomber" });
  for (const part of ["top.leftPocket", "top.zip.pull", "top.zip"])
    expect(jacket.names.has(part), part).toBe(true);
  expect(cloth(jacket.model)).not.toEqual(cloth(bomber.model));
  const { bindings } = atlas(),
    chest = bindings.find((v) => v.region === "chest" && v.male[2] > 40 && v.male[1] < 1350);
  if (!chest) throw Error("No chest sample");
  const query = inspectNative({ top: "suit", fit: 0.72 })(chest.id);
  expect(query.position).not.toEqual(query.dressed);
  expect(query.sliders.some(({ key }) => key === "fit")).toBe(false);
}, 30000);
