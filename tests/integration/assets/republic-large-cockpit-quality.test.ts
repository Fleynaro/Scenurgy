import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryGeometryQuality, GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";

/** @param model - Installed, post-decoration model. @returns A digest of
 * the actual geometry and resolved picks; independent of reporting facts. */
function digest(model: GalleryModel) {
  const hash = createHash("sha256");
  for (const m of model.meshes) {
    hash.update(m.positions);
    if (m.normals) hash.update(m.normals);
    hash.update(m.indices);
    // Damage projects stock-specific parts, including a new explicit
    // range for single-owner batches. Compare the original pick addresses.
    hash.update(
      JSON.stringify(
        m.surfaces?.map((r) => [r.firstIndex, r.indexCount, r.sourcePart ?? r.part]) ?? [
          [0, m.indices.length, m.part],
        ],
      ),
    );
  }
  return hash.digest("hex");
}

/** @param model - Registered airframe including its optional resident.
 * @returns The stable visible identity of every range. Offsets and lengths
 * may change with geometry; stock and ownership may not. */
const binding = (model: GalleryModel) =>
  model.meshes.map((m) => [
    m.part,
    m.stock,
    m.color,
    m.emission,
    m.material,
    m.surfaces?.map((s) => [s.slot, s.part, s.sourcePart]),
  ]);
const cost = (model: GalleryModel) => model.meshes.reduce((n, m) => n + m.indices.length / 3, 0);

/** @param id - Gallery identifier. @returns Normal and device-tier paths,
 * always through the public decorators rather than a direct geometry call. */
function aircraft(id: string) {
  const card = cards.find((c) => c.id === id),
    build = card?.buildGeometry?.bind(card);
  const preset = card?.presets[0]?.values;
  if (!card || !build || !preset) throw Error("Missing geometry tier for " + id);
  return {
    standard: (delta: GalleryValues = {}) => card.build({ ...preset, ...delta }),
    render: (geometryQuality: GalleryGeometryQuality, delta: GalleryValues = {}) =>
      build({ ...preset, ...delta }, { geometryQuality }),
  };
}

for (const id of ["arc-170", "laat-gunship"]) {
  const arc = id === "arc-170";
  it(
    id + " refines each installed station without changing lights, joints, owners or draw count",
    async () => {
      const { standard, render } = aircraft(id),
        base = await standard();
      const targets = arc
        ? ["pilot.display", "navigator.display", "pilot.hood", "navigator.hood"]
        : ["forward.readout", "upper.readout", "port.readout", "starboard.readout"];
      const indexed = (m: GalleryModel, target: string) =>
        m.meshes.reduce(
          (count, x) =>
            count +
            (x.surfaces?.reduce(
              (n, r) => n + ((r.sourcePart ?? r.part) === target ? r.indexCount : 0),
              0,
            ) ?? (x.part === target ? x.indices.length : 0)),
          0,
        );
      let prior = 0;
      for (const q of ["eco", "standard", "high", "ultra"] as const) {
        const model = await render(q);
        expect(binding(model)).toEqual(binding(base));
        expect(model.mechanisms).toEqual(base.mechanisms);
        expect(model.emissionControls).toEqual(base.emissionControls);
        expect(model.emissionControls?.length).toBeGreaterThan(0);
        expect(model.stage).toEqual(base.stage);
        expect(
          model.meshes.every(
            (m) => m.positions.every(Number.isFinite) && m.normals?.every(Number.isFinite),
          ),
        ).toBe(true);
        expect(cost(model)).toBeGreaterThan(prior);
        prior = cost(model);
        if (q === "standard") expect(digest(model)).toBe(digest(base));
        if (q === "ultra") {
          for (const target of targets)
            expect(indexed(model, target), target).toBeGreaterThan(indexed(base, target));
          const damage = await render(q, { destructible: true });
          expect(damage.fracture).toBeDefined();
          expect(digest(damage)).toBe(digest(model));
        }
      }
    },
    25000,
  );
  it(
    id + " leaves remote and unfurnished cuts byte-identical",
    async () => {
      const { standard, render } = aircraft(id);
      const patches: GalleryValues[] = [{ lod: "mid" }, { lod: "far" }];
      if (arc) patches.push({ interior: false });
      for (const p of patches) {
        const expected = digest(await standard(p));
        for (const q of ["eco", "ultra"] as const)
          expect(digest(await render(q, p))).toBe(expected);
      }
    },
    25000,
  );
}

it("keeps maximum ARC fittings and independently rolled canopies under the existing ceiling", async () => {
  const { render } = aircraft("arc-170");
  const patch = {
    gear: true,
    astromech: false,
    canopy: 73,
    aftCanopy: 104,
    hatches: 9,
    vanes: 14,
    ribCount: 32,
    conduits: 10,
    switches: 9,
    slide: 0.15,
    aftSlide: -0.08,
    panelLights: 0,
  };
  const arc = await render("ultra", patch);
  expect(cost(arc)).toBeLessThan(37500);
  expect(arc.mechanisms?.controls.map((c) => c.id)).toEqual(["pilot-canopy", "navigator-canopy"]);
  expect(digest(arc)).toBe(digest(await render("ultra", { ...patch, panelLights: 80 })));
}, 15000);

it("fits the complete LAAT shelf sweep and keeps the panels independent of the aft emitters", async () => {
  const { render } = aircraft("laat-gunship");
  for (const panelArc of [16, 36.5, 48]) {
    const patch = {
      panelArc,
      length: panelArc === 16 ? 14 : 22,
      doorOpening: 37,
      sidePods: panelArc !== 36.5,
      displayPower: 0,
    };
    const ship = await render("ultra", patch);
    expect(cost(ship)).toBeLessThan(50000);
    expect(ship.mechanisms?.controls.filter((c) => c.id === "troop-door")).toHaveLength(2);
    expect(ship.emissionControls?.map((c) => c.label)).toEqual(
      expect.arrayContaining(["Panel illumination", "Engine power"]),
    );
    expect(digest(ship)).toBe(digest(await render("ultra", { ...patch, displayPower: 100 })));
  }
}, 18000);
