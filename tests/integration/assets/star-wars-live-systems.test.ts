import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Scene } from "@babylonjs/core/scene";
import { createInteractionPlayer } from "../../../apps/client/gallery/interactions/player";
import { EmissionBank } from "../../../apps/client/gallery/rendering/emission-bank";
import { expect, it } from "vitest";
import gallery from "@scenurgy/star-wars-pack/gallery";
import { emissionRating, type GalleryValues } from "@scenurgy/asset-sdk";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";

async function build(id: string, values: GalleryValues) {
  const b = gallery.find((item) => item.id === id);
  if (!b) throw Error("Missing ship");
  const source = await b.build({ ...b.presets[0]?.values, ...values });
  const model = bindMechanisms(source);
  const indices = (draws: typeof source.meshes) =>
    draws.reduce((sum, m) => sum + m.indices.length, 0);
  expect(indices(model.meshes)).toBe(indices(source.meshes));
  return model;
}

const drives = [
  "arclight-cruiser",
  "laat-gunship",
  "venator",
  "invisible-hand",
  "millennium-falcon",
  "munificent",
  "star-destroyer",
  "acclamator",
  "lucrehulk",
  "eta-2-jedi-starfighter",
  "alpha3-vwing",
  "a-wing",
  "delta-7",
  "tie-fighter",
  "tie-interceptor",
  "tie-bomber",
  "lambda",
  "droid-tri-fighter",
  "arc-170",
  "slave-i",
  "v19-torrent",
  "x-wing",
  "y-wing",
  "naboo-n1-starfighter",
];
it.each(drives)(
  "keeps %s drive stock addressable at fleet distance",
  async (id) => {
    const model = await build(id, { lod: "far" });
    const circuit = model.emissionControls?.find((c) => c.path?.[0] === "engines");
    if (!circuit) throw Error("No drive power");
    const reached = new Set<string>();
    for (const mesh of model.meshes) {
      const batches = new Set<number | undefined>();
      for (const range of mesh.surfaces ?? [
        { part: mesh.part, sourcePart: undefined, slot: undefined },
      ]) {
        const owner = range.sourcePart ?? range.part;
        const rating = circuit.parts.includes(owner)
          ? emissionRating(circuit, mesh, range.slot)
          : undefined;
        batches.add(rating?.emission);
        if (!rating) continue;
        reached.add(owner);
        expect(rating.emission * circuit.initial).toBeCloseTo(mesh.emission ?? 0, 5);
      }
      expect(batches.size).toBeLessThanOrEqual(1);
    }
    expect(reached).toEqual(new Set(circuit.parts));
  },
  15000,
);

it.each(["near", "mid", "far"])(
  "keeps each %s shoulder independent and only offers physical motion on drawn stock",
  async (lod) => {
    const model = await build("venator", {
      lod,
      beam: 94,
      length: 912,
      destructible: true,
      engineGlow: 0,
    });
    expect(model.fracture).toBeDefined();
    const controls = model.mechanisms?.controls ?? [];
    expect(controls.filter((c) => c.id === "yaw")).toHaveLength(8);
    expect(controls.filter((c) => c.id === "pitch")).toHaveLength(lod === "far" ? 0 : 8);
    expect(controls.filter((c) => c.pulse)).toHaveLength(lod === "far" ? 0 : 8);
    expect(model.motionParents ?? []).toHaveLength(lod === "far" ? 0 : 16);
    expect(controls.filter((c) => c.id === "mainHangarDoors")).toHaveLength(1);
    const motor = model.emissionControls?.[0];
    expect(motor?.initial).toBe(0);
    expect(motor?.parts).toHaveLength(8);
    for (const { part, parent } of model.motionParents ?? []) {
      expect(model.fracture?.components.find((c) => c.part === part)?.supports).toEqual([parent]);
    }
  },
  15000,
);

it("distinguishes dark lenses from their non-emitting metal neighbours, even on a damage build", async () => {
  const model = await build("star-destroyer", {
    engineGlow: false,
    lod: "near",
    destructible: true,
  });
  const c = model.emissionControls?.[0];
  if (!c) throw Error("Missing cold circuit");
  const stock = new Set<number | undefined>();
  for (const m of model.meshes)
    for (const f of m.surfaces ?? []) {
      if (
        (f.sourcePart ?? f.part) !== "drive.port.nozzle" ||
        m.material !== "star-wars:imperial-dark"
      )
        continue;
      stock.add(emissionRating(c, m, f.slot)?.emission);
    }
  expect(stock).toEqual(new Set([undefined, 0.94, 1.11]));
}, 15000);

// Check the retained consumer as well as builder descriptors. In particular
// a drive lens can ride a moving wing: neither the material update nor the
// rigid transform may consume the other action.
const accessories = [
  ["laat-gunship", "Panel illumination"],
  ["naboo-royal-starship", "Position lights"],
  ["vulture-droid", "Optical lenses"],
] as const;
it.each([...drives.map((id) => [id, "Engine power"] as const), ...accessories])(
  "%s can dim a fitted %s lens without replacing a draw",
  async (id, label) => {
    const model = await build(id, {
      lod: id === "vulture-droid" ? 1 : "mid",
      ...(id === "naboo-royal-starship" ? { runningLights: true } : {}),
    });
    const c = model.emissionControls?.find((control) => control.label === label);
    if (!c) throw Error("Missing installed panel " + id);
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine),
        bank = new EmissionBank();
      bank.install(model.emissionControls);
      const draws = model.meshes.map((source) => ({ source, mesh: new Mesh(source.part, scene) }));
      const lenses = draws
        .filter((d) => bank.forMesh(d.source) === c)
        .map(({ source, mesh }) => {
          const material = new PBRMaterial(source.part, scene);
          mesh.material = material;
          bank.attach(c, source, material);
          return { mesh, material };
        });
      expect(lenses.length).toBeGreaterThan(0);
      const live = createInteractionPlayer(
        model.mechanisms,
        draws,
        () => {},
        undefined,
        [],
        undefined,
        model,
        (item, value) => {
          bank.set(item, value);
        },
      );
      const values = () => lenses.map(({ material }) => material.emissiveColor.toLuminance());
      const select = (amount: number) => {
        live.target(c, amount);
        live.advance(2);
        return values();
      };
      expect(select(0)).toEqual(lenses.map(() => 0));
      const high = select(1);
      expect(high.every((x) => x > 0)).toBe(true);
      const low = select(0.25);
      low.forEach((x, i) => {
        expect(x).toBeCloseTo(Number(high[i]) * 0.25, 5);
      });
      const foil = live.controls.find((control) => control.id === "s-foils");
      if (foil) {
        live.target(foil, 0);
        live.advance(2);
        expect(
          lenses.every(
            ({ mesh }) => mesh.rotationQuaternion && Math.abs(mesh.rotationQuaternion.z) > 0.01,
          ),
        ).toBe(true);
        expect(values()).toEqual(low);
      }
      expect(select(1)).toEqual(high);
      for (const light of lenses) expect(light.mesh.material).toBe(light.material);
      live.dispose();
    } finally {
      engine.dispose();
    }
  },
  15000,
);

it("does not offer invisible controls on stripped or parked drawings", async () => {
  const cabin = await build("laat-gunship", { lod: "far" });
  expect(cabin.emissionControls?.some((c) => c.label === "Panel illumination")).not.toBe(true);
  const chrome = await build("naboo-royal-starship", { lod: "mid", runningLights: false });
  expect(chrome.emissionControls?.length ?? 0).toBe(0);
  for (const id of ["arc-170", "x-wing"]) {
    const model = await build(id, { lod: "far", gear: true });
    expect(model.mechanisms?.controls.some((c) => ["radiators", "s-foils"].includes(c.id))).toBe(
      false,
    );
  }
}, 15000);

it.each([0, 52, 91, 100])(
  "retains the authored Eta-2 lens brightness at %s percent during hand-off",
  async (exhaust) => {
    const model = await build("eta-2-jedi-starfighter", { exhaust, lod: "mid" });
    const drive = model.emissionControls?.find((c) => c.path?.[0] === "engines");
    if (!drive) throw Error("Missing Eta-2 circuit");
    const dimmer = new EmissionBank();
    dimmer.install([drive]);
    const lamps = model.meshes.filter((m) => dimmer.forMesh(m) === drive);
    expect(lamps.length).toBeGreaterThan(0);
    for (const lamp of lamps) {
      const rating = emissionRating(drive, lamp);
      if (!rating) throw Error("Missing Eta-2 coating");
      expect(rating.emission * drive.initial).toBeCloseTo(lamp.emission ?? 0, 5);
    }
  },
  15000,
);
