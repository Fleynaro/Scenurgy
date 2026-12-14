import { expect, it } from "vitest";
import {
  compileDirectMechanismRig,
  cyclicMechanismFraction,
} from "@scenurgy/asset-runtime/mechanisms";
import { mechanismAddressKey, validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import chairs from "@scenurgy/furniture-pack/gallery";
import indoor from "@scenurgy/indoor-props-pack/gallery";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { interval } from "./live-geometry";

/** Build once. The sampler below is deliberately unaware of Models UI,
 * camera state, meshes and timers; a host supplies these fractions. */
async function fixture(id: string, lod: 0 | 1 | 2, edits: GalleryValues = {}) {
  const card = [...chairs, ...indoor].find((a) => a.id === id);
  if (!card) throw Error("Missing fixture: " + id);
  const field = card.fields.find((f) => f.key === "lod" || f.geometryLod);
  if (!field) throw Error("Missing detail control");
  const detail = field.kind === "select" ? field.options[lod]?.value : lod;
  if (detail === undefined) throw Error("Unknown LOD");
  const model: GalleryModel = await card.build({
    ...card.presets[0]?.values,
    [field.key]: detail,
    ...edits,
  });
  // Check the real partitioner too. There must be no stale light, carrier
  // or emission owner even if a sparse variant has dropped an accessory.
  bindMechanisms(model);
  return model;
}

function drive(model: GalleryModel) {
  const controls = model.mechanisms;
  validateMechanismManifest(controls);
  const rig = compileDirectMechanismRig(controls, model.motionParents);
  return (...commands: readonly (readonly [owner: string, fraction: number])[]) =>
    rig.sample(
      new Map(
        commands.map(([owner, f]) => {
          const c = controls.controls.find((control) =>
            control.outputs.some((o) => o.part === owner),
          );
          if (!c) throw Error("Missing actuator for " + owner);
          return [mechanismAddressKey(c), f] as const;
        }),
      ),
    );
}
const levels = [0, 1, 2] as const;

it.each(levels)(
  "retains loaded lift support, swivel and independent casters at LOD %i",
  async (lod) => {
    const model = await fixture("task-chair", lod);
    const sample = drive(model);
    const rotate = ["seat.pad", 1] as const;
    const turn = sample(rotate);
    const combined = sample(rotate, ["piston.rod", 1]);
    const rise =
      interval(model, "piston.rod", combined, 1)[1] - interval(model, "piston.rod", [], 1)[1];
    expect(rise).toBeGreaterThan(0.02);
    expect(interval(model, "piston.rod", combined, 1)[0]).toBeLessThan(
      interval(model, "piston.sleeve", [], 1)[1],
    );
    for (const member of ["seat.pad", "plate.mount", "back.pad", "arm.rest.left"]) {
      expect(
        interval(model, member, combined, 1)[1] - interval(model, member, turn, 1)[1],
      ).toBeCloseTo(rise, 6);
      expect(interval(model, member, combined, 0)).toEqual(interval(model, member, turn, 0));
    }
    expect(interval(model, "wheel.0", combined, 1)).toEqual(interval(model, "wheel.0", [], 1));
  },
);

it.each(levels)(
  "spins four independent pivots and a full drum through wrapped phase at LOD %i",
  async (lod) => {
    const trolley = await fixture("serving-trolley", lod);
    const sample = drive(trolley);
    const phases = [-2.75, 0.25, 98.25].map((turns) =>
      sample(["wheel.left.left", cyclicMechanismFraction(turns)]),
    );
    expect(phases[0]).toEqual(phases[1]);
    expect(phases[1]).toEqual(phases[2]);
    const spun = phases[0] ?? [];
    for (const X of ["left", "right"])
      for (const Z of ["left", "right"]) {
        const id = X + "." + Z;
        const pin = "hub.pin." + id;
        const wheel = "wheel." + id;
        const centre = (a: readonly [number, number]) => (a[0] + a[1]) / 2;
        expect(centre(interval(trolley, pin, spun))).toBeCloseTo(
          centre(interval(trolley, wheel, [])),
          6,
        );
        expect(centre(interval(trolley, pin, spun, 1))).toBeLessThan(
          centre(interval(trolley, pin, [], 1)),
        );
        expect(spun.some((p) => p.part === "post." + id)).toBe(false);
      }
    const washer = await fixture("washing-machine", lod, { size: 1.16 });
    const spin = drive(washer);
    const open = spin(["door.rim", 1]);
    const both = spin(["door.rim", 1], ["drum.liner", 0.25]);
    expect(interval(washer, "drum.lifter", both)[0]).toBeGreaterThan(0);
    expect(interval(washer, "drum.lifter", open)[0]).toBeLessThan(0);
    expect(interval(washer, "door.rim", both)).toEqual(interval(washer, "door.rim", open));
    expect(interval(washer, "port.gasket", both)).toEqual(interval(washer, "port.gasket", []));
  },
);

it.each(levels)(
  "exposes continuous, exact material and fixed practical owners at LOD %i",
  async (lod) => {
    const oven = await fixture("microwave", lod);
    expect(oven.lightControls?.[0]).toMatchObject({
      continuous: true,
      initial: 0,
      lens: "case.cavityLamp",
    });
    expect(oven.emissionControls?.[0]?.parts).toEqual(["panel.display"]);
    expect(oven.mechanisms?.controls.some((c) => c.id === "turn")).toBe(lod !== 2);
    const freezer = await fixture("refrigerator", lod, { display: 0.55, doors: 2, lightRails: 1 });
    const panels = freezer.emissionControls?.filter((c) => c.parts[0]?.endsWith("instrument"));
    expect(panels).toHaveLength(2);
    const display = panels?.[0]?.parts[0];
    if (!display) throw Error("Missing moving display");
    expect(interval(freezer, display, drive(freezer)([display, 0.55]))).not.toEqual(
      interval(freezer, display, []),
    );
    expect((await fixture("desk-lamp", lod)).lightControls?.[0]?.continuous).toBe(true);
    expect((await fixture("oil-lamp", lod)).lightControls?.[0]?.continuous).not.toBe(true);
  },
);

it.each(levels)("drives real joinery without detaching its supports at LOD %i", async (lod) => {
  const workbench = await fixture("workbench", lod, { vice: 0.28 });
  const gap = drive(workbench);
  for (const target of [1, 0, 0.28 / 0.32, 0.125]) {
    const posed = gap(["jaw.vise", target]);
    const end = interval(workbench, "top.block", [], 2)[1];
    expect(interval(workbench, "jaw.vise", posed, 2)[0] - end).toBeCloseTo(
      2 * end * 0.32 * target,
      6,
    );
    expect(interval(workbench, "guide.left", posed, 2)[0]).toBeLessThan(end);
    expect(interval(workbench, "screw.vise", posed, 2)[0]).toBeLessThan(end);
  }
  const cot = await fixture("crib", lod, { heightDeck: 0.19, lowering: 0.23 });
  const slide = drive(cot);
  for (const t of [0, 0.5, 1]) {
    const lowered = slide(["rail.side.right", t]);
    expect(interval(cot, "rail.sill.right", lowered, 1)[0]).toBeGreaterThan(0);
    expect(interval(cot, "rail.side.left", lowered, 1)).toEqual(
      interval(cot, "rail.side.left", [], 1),
    );
  }
  expect((await fixture("pew", lod, { kneel: 0 })).mechanisms).toBeUndefined();
  expect((await fixture("canopy-bed", lod, { drape: 0 })).mechanisms).toBeUndefined();
  expect((await fixture("canopy-bed", lod)).mechanisms?.controls).toHaveLength(4);
  const hammock = await fixture("hammock", lod, { sag: 0.51, lift: 0.8, gauge: 0.085 });
  const sway = drive(hammock);
  for (const t of [0, 1]) {
    const ends = sway(["spreader.left", t]);
    for (const piece of ends)
      if (piece.part.startsWith("weave."))
        expect(interval(hammock, piece.part, ends, 1)[0]).toBeGreaterThan(
          interval(hammock, "keel.main", [], 1)[1],
        );
    expect(ends.some((p) => p.part.startsWith("hook."))).toBe(false);
  }
});
