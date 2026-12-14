import { expect, it } from "vitest";
import { checkedGalleryValues, type GalleryModel } from "@scenurgy/asset-sdk";
import gallery from "@scenurgy/russia-pack/automobiles/gallery";
import { vehicleChassis } from "@scenurgy/vehicles-pack/motion";

const card = gallery.find((candidate) => candidate.id === "vaz-2105");
if (!card?.buildGeometry) throw Error("Missing classic car provider");
const build = card.buildGeometry.bind(card);
const padded = checkedGalleryValues(
  card,
  card.presets.find((p) => p.name.startsWith("VAZ-2107"))?.values,
);
/** @param model - Projected geometry. @param owner - A physical part path.
 * @returns Indexed X coordinates only. Batching the same material across
 * multiple components must not pollute the bounds of the inspected part. */
function across(model: GalleryModel, owner: string) {
  const points: number[] = [];
  for (const mesh of model.meshes) {
    const ranges = mesh.surfaces ?? [
      { firstIndex: 0, indexCount: mesh.indices.length, part: mesh.part },
    ];
    for (const range of ranges) {
      if (range.part !== owner) continue;
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++) {
        const vertex = mesh.indices[i];
        const x = vertex === undefined ? undefined : mesh.positions[3 * vertex];
        if (x === undefined) throw Error("Invalid cabin vertex");
        points.push(x);
      }
    }
  }
  return points;
}

it("keeps the padded wheel on the driver's grip axis and relief inside the moving liner", async () => {
  expect(padded).toMatchObject({
    gaugeLayout: "rectangular",
    steeringSpokes: "padded",
    seatPattern: "check",
    doorCards: "ribbed",
  });
  const model = await build(padded, { geometryQuality: "ultra" });
  const steering = vehicleChassis(model)?.seats.find((s) => s.steering)?.steering;
  if (!steering) throw Error("Missing driver's grip");
  const controls = model.mechanisms?.controls;
  const wheel = controls
    ?.find((c) => c.id === "steer")
    ?.outputs.filter((o) => o.part === steering.part);
  expect(wheel).toHaveLength(1);
  expect(wheel?.[0]).toMatchObject({ kind: "hinge", pivot: steering.hub });
  const span = across(model, steering.part);
  expect(Math.max(...span) - steering.hub[0]).toBeCloseTo(steering.radius + 0.012, 4);
  expect(steering.hub[0] - Math.min(...span)).toBeCloseTo(steering.radius + 0.012, 4);
  for (const side of ["left", "right"])
    for (const front of [false, true]) {
      const leaf = side + (front ? "FrontDoor" : "RearDoor");
      const trim = "cabin.interior." + side + "Door" + (front ? "2" : "1");
      const parts = controls?.find((c) => c.id === leaf)?.outputs.map((o) => o.part);
      expect(parts).toEqual(
        expect.arrayContaining([trim, trim + ".pull", trim + ".winder", trim + ".latch"]),
      );
      const inner = (id: string) => Math.min(...across(model, id).map(Math.abs));
      // Being on the right hinge is insufficient when an opaque liner hides the entire moulding.
      expect(inner(leaf + ".liner")).toBeLessThan(Infinity);
      expect(inner(trim)).toBeLessThan(inner(leaf + ".liner"));
      expect(inner(trim + ".pull")).toBeLessThan(inner(trim));
    }
  expect(across(model, "cabin.interior.frontLeft.checks").length).toBeGreaterThan(0);
  const pack = "cabin.dash.cluster.";
  for (const label of ["rpm", "speed"]) {
    const dial = across(model, pack + label);
    expect(dial.length).toBeGreaterThan(0);
    expect(dial.every((x) => (label === "rpm" ? x > steering.hub[0] : x < steering.hub[0]))).toBe(
      true,
    );
  }
  for (const name of ["clock", "battery", "fuel", "coolant", "economy"])
    expect(across(model, pack + name).length).toBeGreaterThan(0);
  expect(model.emissionControls?.some((c) => c.path?.[1] === "instruments")).toBe(true);
});

it("edits cockpit pieces independently and drops small upholstery detail after Near", async () => {
  const mixed = checkedGalleryValues(card, {
    ...padded,
    radio: false,
    centreClock: false,
    ventShape: "round",
    dashInlay: "walnut",
    steeringSpokes: "two",
    headlamps: "twinRound",
    pleats: 13,
    ride: -55,
  });
  for (const lod of ["near", "mid"]) {
    const model = await build({ ...mixed, lod }, { geometryQuality: "high" });
    expect(across(model, "cabin.dash.cluster.clock")).toHaveLength(0);
    expect(across(model, "cabin.dash.radio")).toHaveLength(0);
    expect(across(model, "cabin.dash.cluster.veneer").length).toBeGreaterThan(0);
    expect(across(model, "cabin.dash.cluster.coolant").length).toBeGreaterThan(0);
    expect(across(model, "cabin.interior.frontLeft.checks").length > 0).toBe(lod === "near");
  }
});
