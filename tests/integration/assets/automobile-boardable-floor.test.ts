/* eslint-disable no-restricted-imports -- Inspect actual fabrication triangles before render batching. */
import { expect, it } from "vitest";
import { body } from "../../../asset-packs/vehicles/automobiles/body";
import { cabin } from "../../../asset-packs/vehicles/automobiles/cabin";
import { defaultCabinDetail } from "../../../asset-packs/vehicles/automobiles/cabin-interior";
import { previewCabinDatums } from "../../../asset-packs/vehicles/automobiles/layout";
import { Car, Pen } from "../../../asset-packs/vehicles/automobiles/mesh";
import { serviceSettings } from "../../../asset-packs/vehicles/automobiles/service-settings";
import { doorBays } from "../../../asset-packs/vehicles/automobiles/side-doors";
import { defaults, parameters } from "@scenurgy/vehicles-pack/automobiles/parameters";
import gallery from "@scenurgy/vehicles-pack/gallery";

/** Ray from outboard to the centre along X: barycentric coordinates in YZ. */
function crosses(
  batches: ReturnType<Pen["render"]>,
  y: number,
  z: number,
  side: number,
  minimum = 0.1,
) {
  return batches.some(({ indices, positions }) => {
    for (let i = 0; i < indices.length; i += 3) {
      const a = Number(indices[i]) * 3,
        b = Number(indices[i + 1]) * 3,
        c = Number(indices[i + 2]) * 3;
      const ay = Number(positions[a + 1]),
        az = Number(positions[a + 2]);
      const by = Number(positions[b + 1]) - ay,
        bz = Number(positions[b + 2]) - az;
      const cy = Number(positions[c + 1]) - ay,
        cz = Number(positions[c + 2]) - az;
      const den = by * cz - cy * bz;
      if (Math.abs(den) < 1e-9) continue;
      const u = ((y - ay) * cz - (z - az) * cy) / den;
      const v = (by * (z - az) - bz * (y - ay)) / den;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const x =
        Number(positions[a]) * (1 - u - v) + Number(positions[b]) * u + Number(positions[c]) * v;
      if (x * side > minimum) return true;
    }
    return false;
  });
}

it("keeps ordinary foot entry open below the seat in the requested showroom sedan", () => {
  const card = gallery.find((item) => item.id === "modern-car");
  const preset = card?.presets.find((p) => p.name.includes("Carmine"));
  expect(preset).toBeDefined();
  const p = parameters(
    Object.fromEntries(Object.keys(defaults).map((k) => [k, preset?.values[k]])),
  );
  const car = new Car(p);
  body(car, serviceSettings({}));
  cabin(car, defaultCabinDetail, true);
  const { floor, trim, seat } = previewCabinDatums(car.d);
  expect(trim - floor).toBeGreaterThan(0.32);
  expect(seat - floor).toBeGreaterThan(0.17);
  const fixed = car.parts.filter((part) => part.id === "body");
  const foot = car.parts.find((part) => part.id === "cabin.interior.leftMat");
  const cushion = car.parts.find((part) => part.id === "cabin.interior.frontLeft");
  expect(foot?.at[1]).toBeCloseTo(floor + 0.008);
  expect(cushion?.at[1]).toBeCloseTo(seat + 0.074);
  for (const lod of [0, 1, 2]) {
    const rendered = new Pen(lod).render(fixed);
    for (const { from, to } of doorBays(car))
      for (const side of [-1, 1])
        expect(crosses(rendered, floor + 0.11, from + (to - from) * 0.52, side)).toBe(false);
  }
});

it("keeps wheel arches, floor datums and cabin trim finite across installed cars", () => {
  const card = gallery.find((item) => item.id === "modern-car");
  for (const preset of card?.presets ?? []) {
    const p = parameters(
      Object.fromEntries(Object.keys(defaults).map((k) => [k, preset.values[k]])),
    );
    const car = new Car(p);
    body(car, serviceSettings({}));
    cabin(car, defaultCabinDetail, true);
    const { floor, seat, trim } = previewCabinDatums(car.d);
    expect(floor).toBeLessThan(seat);
    expect(seat).toBeLessThanOrEqual(trim);
    for (const m of new Pen(1).render(car.parts)) {
      expect(m.positions.every(Number.isFinite)).toBe(true);
      expect(m.normals.every(Number.isFinite)).toBe(true);
    }
  }
});
