import { expect, it } from "vitest";
import { canonicalHash } from "@scenurgy/contracts";
import {
  canonicalAssetRecipe,
  decodeAssetRecipeRecord,
  sealAssetRecipe,
  validateBuiltAsset,
  validatePreparedAsset,
} from "@scenurgy/asset-sdk";
import {
  charactersManifest,
  charactersManifest1_1,
  decodeSpecies,
  faceChannels,
  traitLabels,
} from "@scenurgy/characters-pack";
import { characterFixture, control } from "./character-fixture";
import { axisHit, draws, extents, geometryDigest, type Draw } from "./starship-probes";

/** @param surface - All visible draws, including any occluders.
 * @param id - Desired occurrence. @param axis - View direction.
 * @param side - Positive or negative end of that view axis.
 * @returns True for an actual first hit. Cast through sampled triangle
 * interiors so the probe is independent of vertex density and landmark
 * placement. A label on a buried or missing surface cannot satisfy it. */
function visible(surface: readonly Draw[], id: string, axis: 0 | 1 | 2, side: 1 | -1) {
  const selected = surface.find((x) => x.part === id);
  if (!selected) return false;
  const { mesh, range } = selected;
  const stride = 3 * Math.max(1, Math.floor(range.indexCount / 60));
  for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += stride) {
    const centre = (k: number) =>
      [0, 1, 2].reduce(
        (n, j) => n + (mesh.positions[3 * (mesh.indices[i + j] ?? NaN) + k] ?? NaN),
        0,
      ) / 3;
    if (
      axisHit(surface, centre(axis === 0 ? 1 : 0), centre(axis === 2 ? 1 : 2), axis, side)?.part ===
      id
    )
      return true;
  }
  return false;
}

it("restores a clothed three-way hybrid with visible anatomy, moving tail and stable contacts", async () => {
  const { prepare, build } = await characterFixture(charactersManifest, "species");
  const mix = {
    saurian: 0.47,
    lynx: 0.31,
    reef: 0.22,
    faceWidth: 0.08,
    jawWidth: 0.9,
    hair: "bald",
    height: 1.52,
  };
  const record = await prepare({
    ...mix,
    top: "suit",
    neckwear: "tie",
    bottom: "slacks",
    shoes: "oxfords",
    gloves: "full",
  });
  const other = await prepare({
    ...mix,
    top: "tank",
    bottom: "shorts",
    shoes: "none",
    gloves: "fingerless",
  });
  const restored = validatePreparedAsset(
    decodeAssetRecipeRecord(JSON.parse(canonicalAssetRecipe(record))),
  );
  expect(decodeSpecies(restored).parameters).toMatchObject(mix);
  expect(restored.construction.supports).toEqual(other.construction.supports);
  expect(restored.construction.attachments).toEqual(other.construction.attachments);
  expect(restored.construction.parts.some((x) => x.id.endsWith(".claw"))).toBe(false);
  expect(other.construction.parts.some((x) => x.id === "leftIndex.claw")).toBe(true);
  const symbols = new Set<string>(charactersManifest.symbols.map((x) => x.id));
  expect(restored.construction.parts.every((x) => symbols.has(x.type))).toBe(true);
  expect(
    restored.construction.slots.every((x) => symbols.has(x.appearance) && symbols.has(x.substance)),
  ).toBe(true);
  const open = await build(other, 0);
  const near = await build(record, 0);
  expect(near.rig?.joints).toEqual(open.rig?.joints);
  expect(near.rig?.joints).toHaveLength(55);
  expect(near.rig?.joints.slice(-4).map((x) => x.id)).toEqual(["tail1", "tail2", "tail3", "tail4"]);
  expect(near.rig?.clips.find((c) => c.id === "walk")?.tracks.some((x) => x.joint === 54)).toBe(
    true,
  );
  expect(geometryDigest(await build(restored, 0))).toBe(geometryDigest(near));
  let triangles = Infinity,
    bytes = Infinity;
  for (const level of [0, 1, 2]) {
    const built = level === 0 ? near : await build(restored, level);
    const report = validateBuiltAsset(restored, built);
    expect(report.triangles).toBeLessThan(triangles);
    expect(report.bytes).toBeLessThan(bytes);
    triangles = report.triangles;
    bytes = report.bytes;
    expect(built.rig?.joints).toEqual(near.rig?.joints);
    expect(built.rig?.channels).toEqual(faceChannels);
    expect(
      new Set(built.geometry.flatMap((m) => m.skin?.morphs.map((x) => x.channel) ?? [])).size,
    ).toBe(52);
    const surface = draws(restored, built);
    for (const id of ["horn.left", "horn.right", "top.leftLapel", "top.rightLapel", "nose.pad"])
      expect(visible(surface, id, 2, 1), id + " LOD " + String(level)).toBe(true);
    expect(visible(surface, "tail", 2, -1)).toBe(true);
    expect(visible(surface, "tail.fin.upper", 0, 1)).toBe(true);
    expect(
      extents(
        surface.filter((x) => x.part === "tail"),
        2,
      )[0],
    ).toBeLessThan(-0.35);
    for (const foot of built.rig?.joints.filter((j) => j.id.endsWith("Foot")) ?? []) {
      const [x, , z] = foot.at;
      const sole = axisHit(surface, x, z, 1, -1);
      expect(sole?.height).toBeCloseTo(0, 5);
      expect(sole?.appearance).toBe("characters:finish.sole");
    }
  }
}, 30000);

it("replays the original 1.1 human and removes optional anatomy from the neutral mix", async () => {
  const old = await characterFixture(charactersManifest1_1);
  const original = await old.build(await old.prepare(), 0);
  expect(await canonicalHash(charactersManifest1_1)).toBe(
    "b06bd1128c8a814f6793d5caa186e8dd3f5496f8767a052ba991b541e29ef4bd",
  );
  expect(geometryDigest(original)).toBe(
    "3697aac16746d0e5dbf266833a09610b307e75dcfb216d6cfb2c673ccc57f01f",
  );
  const current = await characterFixture(charactersManifest, "species");
  const plain = await current.build(await current.prepare({ tailFin: 1 }), 0);
  expect(geometryDigest(plain)).toBe(geometryDigest(original));
  expect(plain.rig).toEqual(original.rig);
  await expect(old.prepare({ orc: 0.4 })).rejects.toThrow();
  await expect(characterFixture(charactersManifest1_1, "species")).rejects.toThrow();
}, 15000);

it("checks the maximum simultaneous growth, admission, replay and cancellation boundaries", async () => {
  const { operation, input, prepare, token, build, budget } = await characterFixture(
    charactersManifest,
    "species",
  );
  const traits = Object.fromEntries(Object.keys(traitLabels).map((key) => [key, 1]));
  const prepared = await prepare({
    ...traits,
    height: 2.1,
    frostGiant: 1,
    hair: "braid",
    facePaint: "festival",
    beard: "boxed",
    top: "tank",
    bottom: "shorts",
    shoes: "none",
    gloves: "fingerless",
  });
  const decoded = decodeSpecies(prepared);
  for (const level of [0, 1, 2]) {
    const built = await build(prepared, level);
    const report = validateBuiltAsset(prepared, built);
    expect(report.triangles).toBeLessThanOrEqual(budget.triangles);
    expect(report.bytes).toBeLessThanOrEqual(budget.bytes);
    expect(built.geometry.length).toBeLessThan(prepared.construction.slots.length / 3);
    const ids = new Set(draws(prepared, built).map((x) => x.part));
    for (const id of [
      "crest",
      "tusk.left",
      "antenna.right",
      "barbel.left.inner",
      "tendril.right",
      "spike.left.1",
      "leftIndex.claw",
      "tail.fin.upper",
    ])
      expect(ids.has(id), id).toBe(true);
    expect(ids.has("whisker.left.0")).toBe(level < 2);
  }
  const { digest, ...record } = decoded;
  const altered = await sealAssetRecipe({
    ...record,
    parameters: { ...record.parameters, tail: 0 },
  });
  expect(altered.digest).not.toBe(digest);
  await expect(build(altered, 0)).rejects.toThrow();
  await expect(build({ ...prepared, digest: "0".repeat(64) }, 0)).rejects.toThrow();
  await expect(prepare({ frostGiant: 1.0001 })).rejects.toThrow();
  await expect(prepare({ feline: "true" })).rejects.toThrow();
  await expect(prepare({ eyeBlinkLeft: 0.1 })).rejects.toThrow();
  const depleted = { ...budget, triangles: 1 };
  expect(await operation.prepare({ ...input, params: {}, budget: depleted }, control)).toEqual({
    kind: "Unknown",
    reason: "BudgetExceeded",
  });
  const request = { token, prepared, budget, level: 0 };
  expect(await operation.build({ ...request, budget: depleted }, control)).toEqual({
    kind: "Unknown",
    reason: "BudgetExceeded",
  });
  expect(await operation.build({ ...request, level: 3 }, control)).toEqual({
    kind: "Unknown",
    reason: "Unsupported",
  });
  await expect(operation.build(request, { signal: AbortSignal.abort() })).rejects.toThrow();
}, 30000);

it("alters the actual trunk, arms and neck independently at fixed stature", async () => {
  const { prepare, build } = await characterFixture(charactersManifest, "species");
  const wardrobe = {
    top: "jacket",
    bottom: "jeans",
    headwear: "cap",
    shoes: "boots",
    gloves: "full",
  };
  // Use the same manual height and dress in both builds. A colour change,
  // enlarged head mesh or whole-model scale cannot satisfy these distances.
  async function sample(extra: Record<string, number>) {
    const built = await build(await prepare({ ...wardrobe, ...extra }), 1);
    const at = (id: string) => {
      const joint = built.rig?.joints.find((j) => j.id === id);
      if (!joint) throw Error("Missing landmark " + id);
      return joint.at;
    };
    const distance = (a: string, b: string) =>
      Math.hypot(...at(a).map((v, i) => v - (at(b)[i] ?? NaN)));
    return {
      head: at("head"),
      span: distance("leftUpperArm", "rightUpperArm"),
      reach: distance("leftUpperArm", "leftForearm") + distance("leftForearm", "leftHand"),
      neck: distance("neck", "head"),
    };
  }
  const neutral = await sample({});
  const long = await sample({ longArms: 1, longNeck: 1 });
  const wide = await sample({ broadFrame: 1 });
  expect(long.head).toEqual(neutral.head);
  expect(long.reach / neutral.reach).toBeCloseTo(1.2, 5);
  expect(long.neck - neutral.neck).toBeGreaterThan(0.1);
  expect(wide.span / neutral.span).toBeGreaterThan(1.15);
  expect(wide.reach).toBeCloseTo(neutral.reach, 6);
}, 20000);
