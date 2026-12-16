import { createHash } from "node:crypto";
import { Ray } from "@babylonjs/core/Culling/ray.core";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { expect, it } from "vitest";
import {
  checkedGalleryValues,
  validateBuiltAsset,
  validGalleryOpticalBeam,
  type GalleryModel,
} from "@scenurgy/asset-sdk";
import { beamAt } from "../../../apps/client/gallery/rendering/beam-profile";
import { parseSymbol } from "@scenurgy/contracts";
import {
  buildLightsaber,
  lightsaberGallery,
  lightsaberPresets,
  type LightsaberRecipe,
} from "@scenurgy/star-wars-pack/props/lightsabers";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import {
  createInteractionPlayer,
  AffineDraw,
  ownerOf,
} from "../../../apps/client/gallery/interactions/player";

type Model = Awaited<ReturnType<typeof buildLightsaber>>;
const input = (index: number) => {
  const row = lightsaberPresets[index];
  if (!row) throw Error("Missing visual preset");
  return row.values as LightsaberRecipe;
};
const digest = (m: Model) => {
  const h = createHash("sha256");
  for (const batch of m.geometry)
    h.update(batch.positions).update(batch.normals).update(batch.indices);
  return h.digest("hex");
};

/** @param m - Actual selection. Check bytes and ordered slots against SDK, not UI counters. */
function check(m: Model) {
  const pin = "a".repeat(64);
  const report = validateBuiltAsset(
    {
      provider: parseSymbol("star-wars:saber.fixture", ""),
      digest: pin,
      catalog: pin,
      packageDigest: pin,
      dependencyFingerprint: pin,
      recipeVersion: 1,
      construction: m.construction,
    },
    { schemaVersion: 1, recipe: pin, level: m.facts.LOD, geometry: m.geometry },
    { maxTriangles: 80000, maxBytes: 6000000, maxRecords: 4096 },
  );
  expect(report.triangles).toBe(m.facts.Triangles);
  expect(report.vertices).toBe(m.facts.Vertices);
  expect(report.bytes).toBe(m.facts.Bytes);
  const known = new Set(m.symbols.map((s) => s.id));
  expect(m.construction.parts.every((p) => known.has(p.type))).toBe(true);
  expect(m.construction.slots.every((s) => known.has(s.substance) && known.has(s.appearance))).toBe(
    true,
  );
  const slots = new Map(m.construction.slots.map((s) => [s.id, s]));
  const surfaces = m.model.meshes.flatMap((b) => b.surfaces ?? []);
  expect(
    surfaces.every(
      (s) => s.part === slots.get(s.slot)?.part && s.substance === slots.get(s.slot)?.substance,
    ),
  ).toBe(true);
  expect(m.construction.colliders.some((c) => c.part.includes(".blade."))).toBe(false);
  expect(bindMechanisms(m.model).meshes.length).toBeLessThanOrEqual(14);
}

it("admits every owner row at three decreasing budgets, retaining identities and ports", async () => {
  expect(new Set(lightsaberPresets.map((p) => p.name)).size).toBe(20);
  const shapes = new Set<string>();
  for (const preset of lightsaberPresets) {
    expect(checkedGalleryValues(lightsaberGallery, preset.values)).toEqual(preset.values);
    let near = "",
      previous = Infinity;
    for (const lod of [0, 1, 2]) {
      const m = await buildLightsaber({ ...preset.values, lod });
      check(m);
      expect(m.facts.Triangles).toBeLessThan(previous);
      previous = m.facts.Triangles;
      if (!lod) {
        near = JSON.stringify(m.construction);
        shapes.add(digest(m));
      }
      expect(JSON.stringify(m.construction)).toBe(near);
      if (preset === lightsaberPresets[0] || preset === lightsaberPresets[10])
        console.info("Lightsabers", preset.name, m.facts, m.model.meshes.length);
      expect(digest(await buildLightsaber({ ...preset.values, lod }))).toBe(digest(m));
    }
  }
  expect(shapes.size).toBeGreaterThanOrEqual(18);
}, 20000);

it("generates only the requested half with a complementary visible junction and no ordinary cap", async () => {
  for (const id of ["a", "b"] as const) {
    const m = await buildLightsaber({
      ...input(10),
      assembly: id === "a" ? "half-a" : "half-b",
      offset: 45,
      balance: 92,
    });
    check(m);
    expect(m.facts.Blades).toBe(1);
    const ids = m.construction.parts.slice(1).map((p) => p.id);
    expect(ids.every((p) => p.startsWith("saber." + id + "."))).toBe(true);
    expect(ids.some((p) => p.endsWith("joint.boss"))).toBe(true);
    expect(ids.some((p) => p.includes(".cap"))).toBe(false);
    const joint = m.construction.attachments.find((a) => a.id === "coupler." + id);
    expect(joint?.pose.position[0]).toBeCloseTo(((id === "a" ? 1 : -0.92) * 0.251) / 2);
    expect(m.model.mechanisms?.controls.map((c) => c.id)).toEqual(["blade-" + id]);
  }
  const twin = await buildLightsaber({
    ...input(10),
    gap: 72,
    link: false,
    secondColour: 0x44cc55,
    secondLength: 60,
  });
  const ports = twin.construction.attachments.filter((s) => s.id.startsWith("coupler."));
  expect(ports.map((port) => port.pose.position[0])).toEqual([-0.036, 0.036]);
  expect(twin.model.meshes.find((m) => m.material === "saber.bLight")?.color).toEqual([
    68 / 255,
    204 / 255,
    85 / 255,
  ]);
  expect(twin.model.meshes.find((m) => m.material === "saber.aLight")?.color).not.toEqual([
    68 / 255,
    204 / 255,
    85 / 255,
  ]);
  expect(twin.construction.bounds.max[0]).toBeLessThan(1);
  expect(twin.construction.bounds.min[0]).toBeLessThan(-1);
});

it("decouples the four surface and geometry budgets, rejects malformed controls", async () => {
  const shapes = new Set<string>(),
    strength = new Set<number | undefined>();
  for (const tier of ["eco", "standard", "hd", "ultra"] as const) {
    const m = await buildLightsaber(input(10), tier);
    shapes.add(digest(m));
    strength.add(m.model.meshes.find((s) => s.material === "saber.body")?.stockStrength);
  }
  expect(shapes.size).toBe(1);
  expect(strength.size).toBe(4);
  let previous = 0;
  for (const quality of ["eco", "standard", "high", "ultra"] as const) {
    const m = await buildLightsaber(input(10), "hd", quality);
    check(m);
    expect(m.facts.Triangles).toBeGreaterThan(previous);
    previous = m.facts.Triangles;
  }
  for (const bad of [
    { diameter: NaN },
    { lod: 1.5 },
    { colour: 0x1000000 },
    { length: 225, someUnknown: true },
  ])
    await expect(buildLightsaber(bad)).rejects.toThrow();
});

it("keeps geometry valid at both numeric limits and on crossed configurations", async () => {
  for (const bound of ["min", "max"] as const) {
    const p = Object.fromEntries(
      lightsaberGallery.fields.flatMap((f) => (f.kind === "range" ? [[f.key, f[bound]]] : [])),
    );
    for (const lod of [0, 1, 2]) {
      for (const edit of [
        { assembly: "double", sleeve: "bubbles", crown: "flutes", panel: "buttons" },
        { assembly: "single", sleeve: "scroll", crown: "slant", end: "claws" },
        { assembly: "double", sleeve: "windows", crown: "rings", light: false },
        { assembly: "half-b", sleeve: "inlaid", crown: "hood", tip: "needle", link: false },
      ] as const)
        check(await buildLightsaber({ ...p, ...edit, lod }, "eco", "ultra"));
    }
  }
}, 10000);

/** @param model - A complete native preview. @param scene - Test-only Babylon scene.
 * @returns The real partitioned runtime and a point probe for an exact owner. */
function live(model: GalleryModel, scene: Scene) {
  const bound = bindMechanisms(model);
  // Match the renderer: rigid Mesh deliberately ignores the matrix portion of a scaled pose.
  const affine = new Set(
    bound.mechanisms?.controls.flatMap((c) =>
      c.outputs.filter((o) => o.kind === "axialScale").map((o) => o.part),
    ),
  );
  const draws = bound.meshes.map((source) => {
    const Draw = affine.has(ownerOf(source)) ? AffineDraw : Mesh;
    return { source, mesh: new Draw(source.part, scene) };
  });
  const player = createInteractionPlayer(
    bound.mechanisms,
    draws,
    () => {},
    undefined,
    [],
    undefined,
    bound,
  );
  const set = (id: string, v: number) => {
    const c = player.controls.find((c) => c.id === id);
    if (!c) throw Error("Missing control " + id);
    player.target(c, v);
  };
  const x = (part: string, at: number) => {
    const entry = draws.find((d) => d.source.surfaces?.some((s) => s.part === part));
    if (!entry) throw Error("Missing moving owner " + part);
    return Vector3.TransformCoordinates(new Vector3(at, 0, 0), entry.mesh.computeWorldMatrix(true))
      .x;
  };
  return { player, set, x };
}
it("retracts A independently of B and exposes both faces in hilt inspection at every LOD", async () => {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  try {
    for (const lod of [0, 1, 2]) {
      const lit = live((await buildLightsaber({ ...input(10), lod })).model, scene);
      const off = live((await buildLightsaber({ ...input(10), light: false, lod })).model, scene);
      try {
        lit.set("blade-a", 0);
        lit.player.advance(8 / 60);
        expect(lit.x("saber.a.blade.Light", -1)).toBeCloseTo(-0.62, 2);
        lit.player.advance(1);
        const end = lit.x("saber.a.blade.Light", -1);
        expect(end).toBeGreaterThan(-0.25);
        expect(end).toBeLessThan(-0.225);
        expect(lit.x("saber.b.blade.Light", 1)).toBeCloseTo(1);
        lit.player.initial();
        lit.player.advance(1);
        expect(lit.x("saber.a.blade.Light", -1)).toBeCloseTo(-1);
        off.set("separate", 1);
        off.player.advance(1);
        expect(off.x("saber.a.joint.boss", 0)).toBeCloseTo(-0.048);
        expect(off.x("saber.b.joint.boss", 0)).toBeCloseTo(0.048);
      } finally {
        lit.player.dispose();
        off.player.dispose();
      }
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

/** @param m - Rest model. @param ray - Independent nearest optical surface probe.
 * @returns The precise picked range owner, not its shared display finish. */
function pick(m: Model, ray: Ray) {
  let distance = Infinity,
    owner = "";
  for (const b of m.model.meshes) {
    const point = (i: number) => Vector3.FromArray(b.positions, 3 * Number(b.indices[i]));
    for (const s of b.surfaces ?? [])
      for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i += 3) {
        const hit = ray.intersectsTriangle(point(i), point(i + 1), point(i + 2));
        if (hit && hit.distance >= 0 && hit.distance < distance) {
          distance = hit.distance;
          owner = s.part;
        }
      }
  }
  return owner;
}

it("picks the actual split faces from the gap and both optical envelopes separately", async () => {
  for (const lod of [0, 1, 2]) {
    const m = await buildLightsaber({ ...input(10), gap: 80, lod });
    for (const side of [-1, 1]) {
      const id = side < 0 ? "a" : "b";
      const face = new Ray(new Vector3(0, 0.001, 0.001), new Vector3(side, 0, 0));
      const light = new Ray(new Vector3(0.5 * side, 0.001, 0.1), new Vector3(0, 0, -1));
      expect(pick(m, face)).toBe("saber." + id + ".joint.boss");
      expect(pick(m, light)).toBe("saber." + id + ".blade.Light");
    }
  }
});

it("keeps shallow grip bands visible at the angles between old samples, even at Far", async () => {
  const ref = input(10);
  // Center of the first retained silver ring on half A. Use minimal relief
  // to catch one polygon passing inside another on any stock budget.
  const x = (-0.001 * ref.length * (ref.gripAt + ref.gripSpan / (2 * ref.ribs))) / 100;
  for (const [quality, sides] of [
    ["eco", 16],
    ["standard", 32],
    ["high", 48],
    ["ultra", 64],
  ] as const)
    for (const lod of [0, 1, 2]) {
      const m = await buildLightsaber({ ...ref, lod, relief: 4, light: false }, "eco", quality);
      const stride = 1 << lod;
      for (const index of [0.13, 0.93, 1.07, 2.97]) {
        const angle = (2 * Math.PI * index * stride) / sides;
        const direction = new Vector3(0, Math.sin(angle), Math.cos(angle));
        const probe = new Ray(new Vector3(x, 0, 0).add(direction.scale(0.1)), direction.negate());
        expect(pick(m, probe)).toBe("saber.a.grip.beat0");
      }
    }
});
it("authors one analytic optical extent per end and falls continuously from white to coloured fringe", async () => {
  for (const lod of [0, 1, 2]) {
    const m = await buildLightsaber({ ...input(10), lod, link: false, secondColour: 0x41ff76 });
    const lit = m.model.meshes.filter((s) => s.opticalBeam);
    expect(lit).toHaveLength(2);
    for (const draw of lit) {
      const spec = draw.opticalBeam;
      if (!spec) throw Error("Missing optical metadata");
      expect(validGalleryOpticalBeam(spec)).toBe(true);
      expect(validGalleryOpticalBeam({ ...spec, radius: NaN })).toBe(false);
      expect(validGalleryOpticalBeam({ ...spec, end: spec.start })).toBe(false);
      expect(draw.frontFacesOnly).toBe(true);
      expect(draw.indices.length / 3).toBeLessThan(100);
    }
    const centre = beamAt(0, 0.78, 0.9);
    expect(centre.white).toBeGreaterThan(0.97);
    expect(centre.alpha).toBe(1);
    expect(beamAt(0.85, 0.78, 0.9).white).toBe(0);
    expect(beamAt(0.85, 0.78, 0.9).alpha).toBeGreaterThan(0.16);
    expect(beamAt(2, 0.78, 0.9).alpha).toBeLessThan(0.08);
    expect(beamAt(4, 0.78, 0.9).alpha).toBe(0);
  }
});
