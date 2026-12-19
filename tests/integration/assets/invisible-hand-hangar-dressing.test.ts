import { expect, it } from "vitest";
import { availableCameraLocations, checkedGalleryValues } from "@scenurgy/asset-sdk";
import { buildFlight, flightCard } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { handHangarFrame } from "@scenurgy/star-wars-pack/spacecraft/invisible-hand/hangar-frame";
import { buildContactShell } from "../../../apps/client/games/space/contact-shell";
import { Hull, sweep } from "../../../apps/client/games/space/contacts";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";

const p = { length: 1088, beam: 100, bayOpening: 100 };

it("reuses the Episode III parked craft and fixtures without putting solid stock across the arrival lane", async () => {
  const hand = await flightCard("invisible-hand");
  if (!hand) throw Error("Missing registered flagship");
  const base = hand.presets[0];
  if (!base) throw Error("Missing flagship preset");
  const values = checkedGalleryValues(hand, {
    ...base.values,
    dressedHangar: true,
    lod: "near",
  });
  const result = await hand.build(values);
  const names = new Set(result.meshes.map((m) => m.part));
  for (const owner of [
    "parked.anakin",
    "parked.obi-wan",
    "parked.transport",
    "droid.artoo",
    "fixture.overhead.0",
    "fixture.tanks.0",
  ]) {
    expect([...names].some((n) => n.startsWith("hangar." + owner))).toBe(true);
  }
  expect([...names].some((n) => n.startsWith("interior.grievous."))).toBe(false);
  // The installed hangar owns its camera; selecting it is not part of the recipe.
  expect(availableCameraLocations(result).some(({ id }) => id === "main-hangar")).toBe(true);
  const gate = handHangarFrame(p, 1);
  // Only test solid dressing here. The full hull and its shutters have an
  // independent contact regression; retain the field positions byte-for-byte.
  const props = result.meshes.filter((m) => /^hangar\.(parked|fixture|droid)\./u.test(m.part));

  const player = new Hull({
    id: "x-wing",
    position: new Vector3(12, 0, 0),
    half: new Vector3(3.2, 1.5, 6),
    rotation: Quaternion.RotationAxis(Vector3.Up(), -Math.PI / 2),
    velocity: new Vector3(-15, 0, 0),
  });
  // Filter only triangles outside the full swept AABB. No decimation or
  // larger contact budget is needed to verify the relevant detailed stock.
  const [gx, gy, gz] = gate.threshold;
  const nearLane = props.flatMap((m) => {
    const indices: number[] = [];
    for (let i = 0; i < m.indices.length; i += 3) {
      const corners = [m.indices[i], m.indices[i + 1], m.indices[i + 2]].map((v) => (v ?? 0) * 3);
      const overlaps = (axis: number, min: number, max: number) => {
        const points = corners.map((v) => m.positions[v + axis] ?? NaN);
        return Math.max(...points) >= min && Math.min(...points) <= max;
      };
      if (
        overlaps(0, gx - 62, gx + 19) &&
        overlaps(1, gy - 1.6, gy + 1.6) &&
        overlaps(2, gz - 3.25, gz + 3.25)
      )
        indices.push(...corners.map((v) => v / 3));
    }
    return indices.length ? [{ ...m, indices: Uint32Array.from(indices) }] : [];
  });
  if (nearLane.length) {
    const contact = buildContactShell(nearLane, gate.threshold, [220, 25, 180]);
    const carrier = new Hull({
      id: "deck",
      position: Vector3.Zero(),
      half: new Vector3(220, 25, 180),
      contactShell: contact,
    });
    expect(sweep(player, carrier, 4.5)).toBeUndefined();
  }
  const plain = (await buildFlight("invisible-hand")).model.meshes;
  const field = (meshes: typeof result.meshes) =>
    meshes.find((m) => m.material === "star-wars:main.finish.field");
  expect(field(result.meshes)?.positions).toEqual(field(plain)?.positions);
  expect(field(result.meshes)?.opacity).toBe(field(plain)?.opacity);
}, 40_000);

it("does not inflate far flight stock when the original dressing is requested", async () => {
  const far = (
    await buildFlight("invisible-hand", {
      lod: "far",
      geometry: "eco",
      values: { dressedHangar: true },
    })
  ).model.meshes;
  expect(far.some((m) => m.part.startsWith("hangar.parked"))).toBe(false);
  expect(far.some((m) => m.nonSolid)).toBe(true);
}, 20_000);
