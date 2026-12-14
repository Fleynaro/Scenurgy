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
  "venator",
  "invisible-hand",
  "millennium-falcon",
  "munificent",
  "star-destroyer",
  "acclamator",
  "lucrehulk",
  "eta-2-jedi-starfighter",
  "delta-7",
  "tie-fighter",
  "tie-interceptor",
  "tie-bomber",
  "lambda",
  "arc-170",
  "slave-i",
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
