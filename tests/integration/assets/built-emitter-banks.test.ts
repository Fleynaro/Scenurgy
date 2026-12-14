import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Scene } from "@babylonjs/core/scene";
import { galleryEmitterBanks, type GalleryBuilder } from "@scenurgy/asset-sdk";
import { expect, it } from "vitest";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { createInteractionPlayer } from "../../../apps/client/gallery/interactions/player";
import { EmissionBank } from "../../../apps/client/gallery/rendering/emission-bank";
import buildings from "@scenurgy/buildings-pack/gallery";
import streetscape from "@scenurgy/streetscape-pack/gallery";
import utilities from "@scenurgy/utilities-pack/gallery";

function card(id: string): GalleryBuilder {
  const item = [...buildings, ...streetscape, ...utilities].find((b) => b.id === id);
  if (!item) throw Error("Missing card " + id);
  return item;
}

it.each(["cycle-rack", "direction-post", "service-cabinet"])(
  "dims one initially dark %s circuit, not adjacent stock or a separate instance",
  async (id) => {
    const b = card(id),
      values = b.presets[id === "service-cabinet" ? 0 : 3]?.values;
    const raw = await b.build({ ...values, emission: 0 }),
      model = bindMechanisms(raw);
    const [first, second] = model.emissionControls ?? [];
    if (!first || !second) throw Error("Expected two independent circuits");
    expect(first.initial).toBe(0);
    expect(first.path).not.toEqual(second.path);
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine),
        bank = new EmissionBank();
      bank.install(model.emissionControls);
      const owned = model.meshes.filter((mesh) => bank.forMesh(mesh) === first);
      expect(owned.length).toBeGreaterThan(0);
      expect(model.meshes.some((mesh) => !bank.forMesh(mesh))).toBe(true);
      const materials = owned.map((mesh) => {
        const mat = new PBRMaterial(mesh.part, scene);
        bank.attach(first, mesh, mat);
        return mat;
      });
      const player = createInteractionPlayer(
        model.mechanisms,
        [],
        () => {},
        undefined,
        model.lightControls,
        undefined,
        model,
        (control, value) => {
          bank.set(control, value);
        },
      );
      const other = createInteractionPlayer(
        model.mechanisms,
        [],
        () => {},
        undefined,
        model.lightControls,
        undefined,
        model,
      );
      const cover = model.mechanisms?.controls[0];
      if (id === "service-cabinet") {
        if (!cover) throw Error("Expected an independently moving cover");
        expect(cover.outputs.some((o) => first.parts.includes(o.part))).toBe(true);
        player.target(cover, 1);
      }
      const brightness = () =>
        materials.reduce(
          (sum, m) => sum + m.emissiveColor.r + m.emissiveColor.g + m.emissiveColor.b,
          0,
        );
      expect(brightness()).toBe(0);
      player.target(first, 1);
      player.advance(2);
      const on = brightness();
      expect(on).toBeGreaterThan(0);
      player.target(first, 0.375);
      player.advance(1);
      expect(brightness()).toBeCloseTo(on * 0.375);
      expect(player.read(second).current).toBe(0);
      expect(other.read(first).current).toBe(0);
      if (cover) expect(player.read(cover).current).toBe(1);
      player.initial();
      player.advance(2);
      expect(brightness()).toBe(0);
      expect(player.atRest()).toBe(true);
      expect(raw.emissionControls?.[0]?.initial).toBe(0);
      bank.clear();
    } finally {
      engine.dispose();
    }
  },
);

it.each(["cycle-rack", "direction-post", "service-cabinet"])(
  "does not synthesize %s switches for missing or unpowered hardware",
  async (id) => {
    const b = card(id),
      values = b.presets[id === "service-cabinet" ? 0 : 3]?.values;
    const absent =
      id === "cycle-rack"
        ? { reflective: false }
        : id === "direction-post"
          ? { glowing: false }
          : { indicators: 0 };
    const black = id === "service-cabinet" ? { signal: 0 } : { light: 0 };
    for (const change of [absent, black]) {
      const m = bindMechanisms(await b.build({ ...values, ...change }));
      expect(m.emissionControls ?? []).toHaveLength(0);
    }
    for (const lod of ["near", "mid", "far"]) {
      const m = bindMechanisms(await b.build({ ...values, lod }));
      const owners = new Set(
        m.meshes.flatMap(
          (mesh) => mesh.surfaces?.map((s) => s.sourcePart ?? s.part) ?? [mesh.part],
        ),
      );
      for (const c of m.emissionControls ?? [])
        expect(c.parts.every((p) => owners.has(p))).toBe(true);
    }
  },
);

it.each(["houses", "apartments", "commercial", "industrial"])(
  "dims %s architectural circuits and retains owners after fracture projection",
  async (id) => {
    const b = card(id),
      values = b.presets[0]?.values;
    const cold = bindMechanisms(await b.build({ ...values, destructible: false }));
    const warm = bindMechanisms(await b.build({ ...values, destructible: true }));
    expect(warm.emissionControls).toEqual(cold.emissionControls);
    const controls = warm.emissionControls ?? [];
    expect(controls.length).toBeGreaterThan(0);
    const bank = new EmissionBank();
    bank.install(controls);
    const player = createInteractionPlayer(
      warm.mechanisms,
      [],
      () => {},
      undefined,
      warm.lightControls,
      undefined,
      warm,
    );
    for (const c of controls) {
      expect(warm.meshes.some((m) => bank.forMesh(m) === c)).toBe(true);
      player.target(c, 0.25);
    }
    player.advance(1);
    expect(controls.every((c) => player.read(c).current === 0.25)).toBe(true);
    expect(
      warm.meshes
        .filter((m) => bank.forMesh(m))
        .every((m) => m.material === "buildings:finish.light"),
    ).toBe(true);
  },
  20000,
);

it("bounds real owner lists and never invents a rating for missing stock", () => {
  const parts = Array.from({ length: 257 }, (_, i) => "lens." + String(i));
  const spec = { path: ["panel"], label: "Signal", material: "led", parts, emission: 0 };
  expect(galleryEmitterBanks(spec)).toEqual([]);
  expect(galleryEmitterBanks({ ...spec, emission: 2, parts: [] })).toEqual([]);
  expect(() => galleryEmitterBanks({ ...spec, standbyEmission: Infinity })).toThrow();
  const banks = galleryEmitterBanks({ ...spec, emission: 2, parts: [...parts, ...parts] });
  expect(banks.map((c) => c.parts.length)).toEqual([128, 128, 1]);
  expect(new Set(banks.map((c) => JSON.stringify(c.path))).size).toBe(3);
  expect(banks).toEqual(galleryEmitterBanks({ ...spec, emission: 2, parts: [...parts].reverse() }));
});
