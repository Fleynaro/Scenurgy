import { expect, it } from "vitest";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import {
  validateBuiltAsset,
  validatePreparedAsset,
  decodeAssetRecipeRecord,
} from "@scenurgy/asset-sdk";
import type { BuiltAsset, PreparedAsset, ProviderData } from "@scenurgy/asset-sdk";
import {
  charactersManifest,
  charactersManifest1_0,
  decodeHuman,
  faceChannels,
  defaults,
  fields,
} from "@scenurgy/characters-pack";
import gallery from "@scenurgy/characters-pack/gallery";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { checkedValues, measure } from "../../../apps/client/gallery/catalog";
import { draws, axisHit, extents, geometryDigest } from "./starship-probes";

const budget = { work: 128, triangles: 50000, bytes: 8 * 1024 * 1024 };
const control = { signal: new AbortController().signal };

/** @param pack - Exact manifest edition requested by the save.
 * @returns A real worker installation in an unrelated setting. Neither the
 * gallery card nor the editor is used to link or prepare these witnesses. */
async function humanFixture(
  pack: typeof charactersManifest | typeof charactersManifest1_0 = charactersManifest,
) {
  const pin = {
    namespace: pack.namespace,
    version: pack.version,
    digest: await canonicalHash(pack),
  };
  const setting = {
    schemaVersion: 1,
    namespace: "rehearsal",
    version: "1.0.0",
    dependencies: [pin],
    symbols: [{ id: "rehearsal:room", kind: "setting", label: "Rehearsal room" }],
  };
  const stage = {
    namespace: setting.namespace,
    version: setting.version,
    digest: await canonicalHash(setting),
  };
  const bytes = new Map(
    [pack, setting].map((x, i) => [
      i ? stage.digest : pin.digest,
      new TextEncoder().encode(canonicalJson(x)),
    ]),
  );
  const catalog = await loadCatalog([pin, stage], {
    read: (requested) => Promise.resolve(bytes.get(requested.digest)),
  });
  const registry = await linkWorkerAssetRegistry(catalog, control.signal);
  const operation = registry.open("person", "characters:human", { setting: "rehearsal:room" });
  const frame = parseDurableId("fixture:studio", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("main", ""),
    job: parseLocalId("visitor", ""),
  };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    seed: parseWorldSeed(615),
    feature: "visitor",
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-2, 0, -2], max: [2, 3, 2] } as const,
  };
  /** @param params - Pins independent of gallery examples. @returns Verified preparation. */
  async function prepare(params: ProviderData = {}) {
    const value = await operation.prepare({ ...input, params }, control);
    if (value.kind !== "Witness") throw Error("Expected human preparation");
    return value.value;
  }
  /** @param prepared - Accepted descriptor. @param level - Detail index. @returns Validated fresh geometry. */
  async function build(prepared: PreparedAsset, level: number) {
    const value = await operation.build({ prepared, level, token, budget }, control);
    if (value.kind !== "Witness") throw Error("Expected human build");
    return value.value;
  }
  return { operation, token, prepare, build };
}

/** @param built - Indexed skin. @returns Peak absolute travel of each action
 * across actual referenced vertices, excluding the auxiliary product field. */
function travel(built: BuiltAsset) {
  const result = new Map<string, number>();
  for (const m of built.geometry) {
    const referenced = new Set(m.indices);
    if (!m.skin) throw Error("Unskinned human surface");
    for (const { channel, modulator, vertices, deltas } of m.skin.morphs) {
      if (modulator) continue;
      let max = result.get(channel) ?? 0;
      for (const [i, index] of vertices.entries()) {
        if (!referenced.has(index)) continue;
        for (let j = 0; j < 3; j++) max = Math.max(max, Math.abs(deltas[3 * i + j] ?? NaN));
      }
      result.set(channel, max);
    }
  }
  return result;
}

/** @param built - Bind pose with either footwear or bare feet. Each ankle
 * must have a referenced contact vertex directly below its pivot. Merely
 * checking a global minimum lets a floating heel or missing sole pass. */
function assertFootContacts(built: BuiltAsset) {
  for (const id of ["leftFoot", "rightFoot"]) {
    const joint = built.rig?.joints.find((j) => j.id === id);
    if (!joint) throw Error("Missing foot joint");
    const [x, , z] = joint.at;
    expect(
      built.geometry.some((m) =>
        m.indices.some(
          (i) =>
            Math.hypot(
              (m.positions[3 * i] ?? NaN) - x,
              m.positions[3 * i + 1] ?? NaN,
              (m.positions[3 * i + 2] ?? NaN) - z,
            ) < 1e-6,
        ),
      ),
      id,
    ).toBe(true);
  }
}

it("preserves semantic ownership, measurable contacts and all facial controls at each detail", async () => {
  const { prepare, build } = await humanFixture();
  const recipe = await prepare({
    height: 1.56,
    legLength: 0.15,
    shoulderWidth: 0.06,
    muscle: 0.94,
    fat: 0.96,
    top: "longSleeve",
    bottom: "shorts",
    shoes: "none",
    hair: "ponytail",
    beard: "goatee",
    faceWidth: 0.1,
    jawWidth: 0.88,
    eyeSpacing: 0.9,
  });
  const restored = validatePreparedAsset(
    decodeAssetRecipeRecord(JSON.parse(canonicalJson(recipe))),
  );
  const symbols = new Set<string>(charactersManifest.symbols.map((row) => row.id));
  const { parts, slots, supports, attachments, colliders } = recipe.construction;
  expect(parts.every((part) => symbols.has(part.type))).toBe(true);
  expect(slots.every((s) => symbols.has(s.substance) && symbols.has(s.appearance))).toBe(true);
  expect(supports).toHaveLength(2);
  expect(attachments).toHaveLength(2);
  expect(colliders[0]).toMatchObject({ response: "solid", shape: { kind: "capsule" } });
  expect(recipe.construction.fracture.kind).toBe("none");
  let triangles = Infinity,
    bytes = Infinity;
  const near = await build(recipe, 0);
  for (const level of [0, 1, 2]) {
    const built = level === 0 ? near : await build(restored, level);
    const measured = validateBuiltAsset(recipe, built);
    expect(measured.triangles).toBeLessThan(triangles);
    expect(measured.bytes).toBeLessThan(bytes);
    triangles = measured.triangles;
    bytes = measured.bytes;
    expect(built.rig?.joints).toEqual(near.rig?.joints);
    expect(built.rig?.joints.length).toBe(61);
    // Palette growth must buy real deforming vertices at every LOD.
    const palette = built.rig?.joints ?? [];
    const influences = new Set<number>();
    for (const mesh of built.geometry) {
      const skin = mesh.skin;
      if (skin)
        for (const v of mesh.indices)
          for (let lane = 0; lane < 4; lane++) {
            const i = v * 4 + lane;
            if ((skin.weights[i] ?? 0) > 0.001) influences.add(skin.indices[i] ?? -1);
          }
    }
    const helpers = palette.filter(
      (j) => j.id.endsWith("Roll") || j.id === "lumbar" || j.id === "cervical",
    );
    expect(helpers).toHaveLength(10);
    for (const helper of helpers)
      expect(influences.has(palette.indexOf(helper)), helper.id).toBe(true);
    expect(built.rig?.channels).toEqual(faceChannels);
    expect(faceChannels).toHaveLength(52);
    assertFootContacts(built);
    const offsets = travel(built);
    expect(offsets.size).toBe(52);
    for (const id of faceChannels) expect(offsets.get(id), id).toBeGreaterThan(0.00001);
    const surface = draws(recipe, built);
    expect(extents(surface, 1)[0]).toBeCloseTo(0, 6);
    expect(axisHit(surface, 0.005, 1.24, 2, 1)?.part).toBe("top");
    for (const id of [
      "leftHand",
      "rightHand",
      "mouth.upper",
      "mouth.tongue",
      "eye.left.iris",
      "eye.right.iris",
      "nose",
      "leftThumb",
      "rightThumb",
      "hair",
      "beard",
    ]) {
      expect(
        surface.some((x) => x.part === id),
        id,
      ).toBe(true);
    }
    for (const { id } of recipe.construction.slots.filter((s) => s.part.endsWith(".instep"))) {
      expect(
        extents(
          surface.filter((x) => x.part === id),
          1,
        )[0],
      ).toBeCloseTo(0, 6);
    }
    expect(surface.some((x) => x.part.includes(".shoe"))).toBe(false);
    expect(built.geometry.length).toBeLessThan(slots.length / 2);
  }
  expect(geometryDigest(await build(restored, 0))).toBe(geometryDigest(near));
}, 20000);

it("distinguishes real ocular and jaw motions, and animates the same rig under garments", async () => {
  const { prepare, build } = await humanFixture();
  const bare = await prepare({ hair: "bald", top: "none", bottom: "none", shoes: "none" });
  const dressed = await prepare({
    hair: "bald",
    top: "jacket",
    bottom: "trousers",
    shoes: "boots",
  });
  const a = await build(bare, 0),
    b = await build(dressed, 0);
  assertFootContacts(a);
  assertFootContacts(b);
  expect(a.rig?.joints).toEqual(b.rig?.joints);
  expect(a.rig?.clips.map((c) => c.id)).toEqual([
    "idle",
    "walk",
    "run",
    "wave",
    "squat",
    "nod",
    "grip",
    "t-pose",
  ]);
  const visible = draws(dressed, b);
  expect(axisHit(visible, 0.001, 1.17, 2, 1)?.part).toBe("top.zip");
  expect(axisHit(visible, 0.06, 1.2, 2, 1)?.part).toBe("top");
  expect(axisHit(draws(bare, a), 0.06, 1.2, 2, 1)?.part).toBe("chest");
  expect(a.geometry.map((m) => m.id)).not.toContain("hair");
  expect(a.geometry.map((m) => m.id)).not.toContain("shirt");
  expect(b.geometry.find((m) => m.id === "shirt")?.skin?.weights.some((w) => w > 0 && w < 1)).toBe(
    true,
  );
  const used = new Set<number>();
  for (const m of a.geometry) {
    if (!m.skin) throw Error("Missing skin");
    for (const [i, n] of m.skin.indices.entries()) if ((m.skin.weights[i] ?? 0) > 0) used.add(n);
  }
  expect(a.rig?.joints.filter((_, i) => !used.has(i)).map((j) => j.id)).toEqual([]);
  for (const side of ["Left", "Right"]) {
    const eye = a.geometry.find((m) => m.id === "iris");
    const gaze = eye?.skin?.morphs.find((m) => m.channel === "eyeLookOut" + side);
    if (!gaze || !eye) throw Error("Missing gaze");
    const sign = side === "Left" ? 1 : -1;
    expect(gaze.vertices.every((i) => sign * (eye.positions[3 * i] ?? 0) > 0)).toBe(true);
    expect(gaze.deltas.every((d, i) => i % 3 !== 0 || sign * d > 0)).toBe(true);
  }
  const lip = a.geometry.find((m) => m.id === "lip")?.skin;
  expect(lip?.morphs.some((m) => m.channel === "jawOpen" && m.modulator === "mouthClose")).toBe(
    true,
  );
  expect(
    lip?.morphs
      .find((m) => m.channel === "jawOpen" && !m.modulator)
      ?.deltas.some((x, i) => i % 3 === 1 && x < -0.01),
  ).toBe(true);
}, 15000);

it("refuses invalid pins, stale preparations, cancelled requests and insufficient leases", async () => {
  const { operation, token, prepare, build } = await humanFixture();
  await expect(prepare({ eyeBlinkLeft: 0.4 })).rejects.toThrow();
  const prepared = await prepare();
  const edited = { ...prepared, parameters: { ...defaults, fat: 0.89 } };
  await expect(build(edited, 0)).rejects.toThrow();
  const incomplete = { ...prepared, parameters: {} };
  expect(() => decodeHuman(incomplete)).toThrow();
  const request = { prepared, level: 0, token, budget };
  expect(await operation.build({ ...request, budget: { ...budget, bytes: 1 } }, control)).toEqual({
    kind: "Unknown",
    reason: "BudgetExceeded",
  });
  expect(await operation.build({ ...request, level: 3 }, control)).toEqual({
    kind: "Unknown",
    reason: "Unsupported",
  });
  await expect(operation.build(request, { signal: AbortSignal.abort() })).rejects.toThrow();
});

it("builds every gallery example with complete domains and a transferable independent rig", async () => {
  const card = gallery[0];
  if (!card) throw Error("Missing human card");
  expect(card.fields).toHaveLength(fields.length + 1);
  for (const preset of card.presets) {
    const values = checkedValues(card, preset.values);
    const model = await card.build(values);
    const stats = measure(model);
    expect(stats.triangles).toBeLessThanOrEqual(budget.triangles);
    expect(stats.bytes).toBeLessThan(budget.bytes);
    expect(model.rig?.channels).toHaveLength(52);
    expect(model.meshes.every((mesh) => mesh.skin && mesh.roughness !== undefined)).toBe(true);
  }
}, 30000);

it("opens the retained 1.0.0 catalog and replays the original default geometry", async () => {
  const { prepare, build } = await humanFixture(charactersManifest1_0);
  const record = await prepare();
  const restored = validatePreparedAsset(
    decodeAssetRecipeRecord(JSON.parse(canonicalJson(record))),
  );
  const original = await build(restored, 0);
  expect(await canonicalHash(charactersManifest1_0)).toBe(
    "91ab2ec3cf402813c075b41771833b56d1ea555cab27ca2628633b8910b1dbcc",
  );
  expect(geometryDigest(original)).toBe(
    "da9a29dc075971daef8c4f42da5ea0c03aac8812f95357e35bfc7873542227b8",
  );
  await expect(prepare({ gloves: "full" })).rejects.toThrow();
  expect(original.rig?.channels).toEqual(faceChannels);
});

it("paints the selected cheek on the live face at each detail level", async () => {
  const { prepare, build } = await humanFixture();
  const params = { hair: "bald", asymmetry: 0, paintSide: "left", paintScale: 1 };
  const painted = await prepare({ ...params, facePaint: "diamonds" });
  const plain = await prepare(params);
  expect(plain.construction.parts.some((part) => part.id.startsWith("paint."))).toBe(false);
  expect(painted.construction.parts.some((part) => part.id.startsWith("paint.right"))).toBe(false);
  // The cheek centre sits 75 mm above the chin on a 230 mm reference head.
  // Probe well inside the central diamond to avoid ambiguous shared edges.
  const y = defaults.height * (1 - (0.134 * 155) / 230);
  for (const level of [0, 1, 2]) {
    const model = await build(painted, level),
      surface = draws(painted, model);
    expect(axisHit(surface, 0.041, y, 2, 1)?.part).toBe("paint.left.centre");
    expect(axisHit(surface, -0.041, y, 2, 1)?.part).toBe("head");
    for (const id of ["pigment", "accent"]) {
      const dye = model.geometry.find((mesh) => mesh.id === id);
      expect(
        dye?.skin?.morphs.some((m) => m.channel === "cheekPuff" && m.deltas.some((x) => x !== 0)),
      ).toBe(true);
    }
    const base = await build(plain, level);
    expect(model.rig).toEqual(base.rig);
    // Pigment is a separate coating. Enabling it must never deform the
    // neutral landmark samples or create a second hidden head.
    expect(model.geometry.find((m) => m.id === "skin")?.positions).toEqual(
      base.geometry.find((m) => m.id === "skin")?.positions,
    );
  }
  await expect(prepare({ facePaint: "festival", paintSide: "cameraLeft" })).rejects.toThrow();
}, 15000);
