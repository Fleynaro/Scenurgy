import { expect, it } from "vitest";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { checkedGalleryValues, type GalleryModel } from "@scenurgy/asset-sdk";
import { decodeVaz2105 } from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/automobiles/gallery";
import { vehicleChassis } from "@scenurgy/vehicles-pack/motion";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { axisHit } from "./starship-probes";

const card = gallery.find((c) => c.id === "vaz-2105");
if (!card?.buildGeometry) throw Error("Missing classic family");
const build = card.buildGeometry.bind(card);
const stock = checkedGalleryValues(card, card.presets[0]?.values);
const wagon = { ...stock, bodyStyle: "wagon", bootLining: "carpet", plate: true };

/** @param model - Actual multi-owner gallery batches.
 * @param fraction - Continuous liftgate control.
 * @returns Optical triangles in their posed locations. Rotate moving owners
 * only, not another part sharing the same glass or body-paint buffer. */
function posed(model: GalleryModel, fraction: number) {
  const gate = model.mechanisms?.controls.find((c) => c.id === "trunk");
  if (!gate) throw Error("Missing liftgate");
  const hinges = new Map(gate.outputs.filter((o) => o.kind === "hinge").map((o) => [o.part, o]));
  return model.meshes.flatMap((m) => {
    const ranges = m.surfaces ?? [{ part: m.part, firstIndex: 0, indexCount: m.indices.length }];
    return ranges.map((range) => {
      const hinge = hinges.get(range.part);
      const mesh = hinge && fraction ? { ...m, positions: m.positions.slice() } : m;
      if (hinge && fraction) {
        expect(hinge.axis).toEqual([1, 0, 0]);
        const c = Math.cos(fraction * hinge.radians),
          s = Math.sin(fraction * hinge.radians);
        const [, y, z] = hinge.pivot;
        for (const i of new Set(
          m.indices.subarray(range.firstIndex, range.firstIndex + range.indexCount),
        )) {
          const a = Number(m.positions[3 * i + 1]) - y,
            b = Number(m.positions[3 * i + 2]) - z;
          mesh.positions[3 * i + 1] = y + a * c - b * s;
          mesh.positions[3 * i + 2] = z + a * s + b * c;
        }
      }
      return { mesh, range, part: range.part, appearance: m.material };
    });
  });
}

it.each(["near", "mid", "far"])(
  "clears the entire cargo opening and preserves both fixed light towers at %s",
  async (lod) => {
    const model = await build({ ...wagon, lod }, { geometryQuality: "ultra" });
    const gate = model.mechanisms?.controls.find((c) => c.id === "trunk");
    const owners = gate?.outputs.map((o) => o.part);
    expect(owners).toEqual(
      expect.arrayContaining([
        "boot",
        "boot.plate",
        "cabin.backlight",
        "cabin.backlight.frame",
        "cabin.backlight.seal",
      ]),
    );
    if (lod !== "far")
      expect(owners).toEqual(expect.arrayContaining(["boot.pull", "boot.carpet", "boot.wiper"]));
    const rig = vehicleChassis(model);
    const latch = rig?.deformation?.closures?.find((c) => c.parts.includes("boot"));
    expect(latch?.parts).toEqual(owners);
    expect(latch?.latch[1]).toBeLessThan(0.57);
    expect(rig?.seats).toHaveLength(4);
    const closed = posed(model, 0),
      opened = posed(model, 1);
    // Both the lower steel and the glass lean forward with height. Use
    // the actual meshes and sample outside the registration plate.
    for (const [part, down, up, minimum, maximum] of [
      ["boot", 0.595, 0.84, 0.25, 0.45],
      ["cabin.backlight", 1.025, 1.31, 0.55, 0.80],
    ] as const) {
      const low = axisHit(closed, 0.277, down, 2, -1);
      const high = axisHit(closed, 0.277, up, 2, -1);
      expect(low?.part).toBe(part);
      expect(high?.part).toBe(part);
      const rake = ((high?.height ?? NaN) - (low?.height ?? NaN)) / (up - down);
      expect(rake).toBeGreaterThan(minimum);
      expect(rake).toBeLessThan(maximum);
    }
    const parts = new Set(closed.map((d) => d.part));
    for (const side of ["left", "right"]) {
      expect(parts.has("cabin." + side + ".quarter")).toBe(true);
      expect(parts.has("cabin." + side + ".pillarD")).toBe(true);
      const s = side === "left" ? 1 : -1;
      const check = (x: number, y: number) => axisHit(opened, s * x, y, 2, -1);
      expect(check(0.633, 0.71)?.part).toBe("rear." + side);
      expect(check(0.701, 0.71)?.part).toBe("rear." + side + ".indicator");
      expect(check(0.701, 0.589)?.part).toBe("rear." + side + ".reverse");
      expect(axisHit(closed, s * 0.332, 0.701, 2, -1)?.part).toBe("boot");
      expect(axisHit(closed, s * 0.332, 1.199, 2, -1)?.part).toBe("cabin.backlight");
      expect(check(0.332, 0.701)?.part).toBe("cabin.rear" + (s > 0 ? "Left" : "Right") + "Seat");
      expect(check(0.332, 1.199)?.height).toBeGreaterThan(-0.98);
      expect(check(0.332, 0.394)?.part).toBe("rear");
    }
    for (const z of [-1.786, -1.501, -1.24, -1.05])
      expect(axisHit(opened, 0.19, z, 1, 1, 0.89)?.part).toBe("cargoWell.floor");
  },
  15000,
);

it("combines wagon equipment with the three front treatments on the same card", async () => {
  expect(() => decodeVaz2105({ bodyStyle: "sedan-wagon" })).toThrow();
  for (const v of [
    {},
    { headlamps: "twinRound", quarterBars: true },
    { grilleRise: 54, grilleFrame: true },
  ]) {
    const model = await build(
      {
        ...wagon,
        ...v,
        bootLining: "bare",
        bootMat: true,
        spareWheel: false,
        toolkit: true,
        lod: "mid",
      },
      { geometryQuality: "eco" },
    );
    const parts = new Set(posed(model, 0).map((d) => d.part));
    expect(parts.has("cargoWell.tools")).toBe(true);
    expect(parts.has("cargoWell.spare")).toBe(false);
    expect(parts.has("boot.card")).toBe(true);
    expect(parts.has("boot.carpet")).toBe(false);
    expect(vehicleChassis(model)?.wheels).toHaveLength(4);
  }
}, 15000);

it("breaks glass then deforms rear steel without relying on a shared aperture material", async () => {
  const model = await build(
    { ...wagon, destructible: true, lod: "far" },
    { geometryQuality: "standard" },
  );
  const session = createGalleryDamageSession(bindMechanisms(model));
  const pane = session.pick([0.27, 1.19, -4], [0, 0, 1]);
  if (!pane) throw Error("Missing rear pane");
  expect(pane.part).toBe("cabin.backlight");
  expect(session.impact(pane, 0.32, 0.54).removed).toBeGreaterThan(0);
  const metal = session.pick([-0.371, 0.701, -4], [0, 0, 1]);
  if (!metal) throw Error("Missing liftgate pressing");
  expect(metal.part).toBe("boot");
  expect(session.deform(metal, 0.62).changed.length).toBeGreaterThan(0);
}, 15000);
