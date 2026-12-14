import { expect, it } from "vitest";
import { dog, DogBuilder } from "@scenurgy/animals-pack";
import gallery from "@scenurgy/animals-pack/gallery";
import { measure } from "../../../apps/client/gallery/catalog";

/** @param id - Public family identifier, never a preset label. */
function family(id: string) {
  const card = gallery.find((item) => item.id === id);
  if (!card?.presets[0]) throw Error("Missing animal " + id);
  return { card, values: card.presets[0].values };
}

it.each(["dog", "horse", "felid", "ruminant", "snake", "crocodilian", "bird"])(
  "opts only near mammal coats into metric pile: %s",
  async (id) => {
    const { card, values } = family(id);
    const mammal = !["bird", "crocodilian", "snake"].includes(id);
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build({ ...values, lod });
      measure(model);
      const coats = model.meshes.filter((mesh) => mesh.detail?.nap !== undefined);
      expect(coats).toHaveLength(mammal && lod === "near" ? 1 : 0);
      for (const coat of coats) {
        expect(coat.material).toBe("animals:finish.fur");
        expect(coat.skin).toBeDefined();
        expect(coat.flow?.length).toEqual((2 * coat.positions.length) / 3);
        expect(coat.surfaceMap).toBeUndefined();
        expect(coat.emission).toBeUndefined();
      }
      if (id === "bird" && lod === "near")
        expect(model.meshes.some((mesh) => mesh.detail?.kind === "fibres")).toBe(true);
    }
  },
);

it("keeps World grid UVs, bind geometry and range ownership independent of the Gallery comb", async () => {
  const { card } = family("dog");
  const parameters = dog.parse({
    seed: 6811,
    ears: "rose",
    height: 0.43,
    fluff: 0.87,
    pattern: "wolf",
    collar: true,
  });
  const original = new DogBuilder("inspection")
    .anatomy(parameters)
    .model.render(0, new AbortController().signal);
  const world = original.find((stream) => stream.id === "fur");
  if (!world || world.mapping.kind !== "uv0") throw Error("Missing provider chart");
  const model = await card.build({ lod: "near", ...parameters });
  const coat = model.meshes.find((m) => m.detail?.nap !== undefined);
  if (!coat?.flow) throw Error("Missing metric coat");
  expect(world.mapping.uv.every(Number.isInteger)).toBe(true);
  expect(coat.flow.some((n) => !Number.isInteger(n))).toBe(true);
  expect(coat.flow.byteLength).toBe(world.mapping.uv.byteLength);
  expect(coat.positions).toEqual(world.positions);
  expect(coat.indices).toEqual(world.indices);
  expect(coat.colors).toEqual(world.colors);
  expect(coat.skin).toEqual(world.skin);
  expect(
    coat.surfaces?.map(({ slot, firstIndex, indexCount }) => ({ slot, firstIndex, indexCount })),
  ).toEqual(world.surfaces);
  for (const nap of [-0.1, 1.01, NaN, Infinity])
    expect(() =>
      measure({ meshes: [{ ...coat, detail: { kind: "fibres", strength: 1, nap } }] }),
    ).toThrow(/material detail/);
  expect(() =>
    measure({ meshes: [{ ...coat, detail: { kind: "grain", strength: 1, nap: 0.5 } }] }),
  ).toThrow(/material detail/);
});

it("changes pile length with furnishings, and preserves the chart on repeated builds", async () => {
  const { card, values } = family("dog");
  const samples = [];
  for (const fluff of [0, 1, 0]) {
    const model = await card.build({ ...values, fluff });
    const coat = model.meshes.find((mesh) => mesh.detail?.nap !== undefined);
    if (!coat?.detail || !coat.flow) throw Error("Missing fur");
    samples.push({ flow: coat.flow, nap: coat.detail.nap, roughness: coat.roughness });
  }
  expect(samples[0]).toEqual(samples[2]);
  expect(samples[0]?.nap).toBeLessThan(samples[1]?.nap ?? 0);
  expect(samples[0]?.roughness).toBeLessThan(samples[1]?.roughness ?? 0);
});
