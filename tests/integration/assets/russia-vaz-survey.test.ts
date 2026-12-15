import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { applyPose, checkedGalleryValues, type GalleryModel } from "@scenurgy/asset-sdk";
import { decodeVaz2105Survey } from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/automobiles/gallery";
import { vehicleChassis } from "@scenurgy/vehicles-pack/motion";
import { expect, it } from "vitest";
import { measure } from "../../../apps/client/gallery/catalog";
import { resolveRoadCard } from "../../../apps/client/games/drive/providers";

const card = resolveRoadCard("russia/vaz-2105-survey");
if (!card.buildGeometry) throw Error("Missing VAZ Survey card");
const build = card.buildGeometry.bind(card);
const stock = checkedGalleryValues(card, card.presets[0]?.values);

/** @param model - Actual batched output, before a renderer repartitions motion.
 * @returns Per-owner vertices referenced by the material ranges. */
function inventory(model: GalleryModel) {
  const parts = new Map<string, number[][]>();
  for (const mesh of model.meshes) {
    for (const s of mesh.surfaces ?? [
      { part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length },
    ]) {
      const points = parts.get(s.part) ?? [];
      for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++) {
        const n = mesh.indices[i]! * 3;
        points.push([mesh.positions[n]!, mesh.positions[n + 1]!, mesh.positions[n + 2]!]);
      }
      parts.set(s.part, points);
    }
  }
  return parts;
}

it("keeps the Survey address distinct from the VAZ family and rejects unrelated recipes", () => {
  expect(gallery.filter((c) => c.id === "vaz-2105")).toHaveLength(1);
  expect(gallery.filter((c) => c.id === "vaz-2105-survey")).toHaveLength(1);
  expect(card.presets).toHaveLength(5);
  expect(() => decodeVaz2105Survey({ bodyStyle: "wagon" })).toThrow();
  expect(() => decodeVaz2105Survey({ diameter: 581 })).toThrow();
});

it.each(card.presets)(
  "keeps Survey wheel contact, rear drive and closure registration for $name",
  async ({ values }) => {
    let previous = Infinity;
    for (const lod of ["near", "mid", "far"]) {
      const vehicle = await build(checkedGalleryValues(card, { ...values, lod }), {
        geometryQuality: "ultra",
      });
      const { triangles } = measure(vehicle);
      expect(triangles).toBeLessThan(previous);
      expect(triangles).toBeLessThanOrEqual(lod === "near" ? 89000 : lod === "mid" ? 30000 : 12000);
      previous = triangles;
      const parts = inventory(vehicle),
        rig = vehicleChassis(vehicle);
      const controls = vehicle.mechanisms?.controls;
      if (!rig || !controls) throw Error("Missing live car");
      expect(rig.seats).toHaveLength(4);
      expect(rig.seats.find((s) => s.steering)?.entryDoor).toBe("leftFrontDoor");
      expect(rig.wheels).toHaveLength(4);
      const roll = controls.find((c) => c.id === "roll");
      for (const wheel of rig.wheels) {
        expect(wheel.driveShare).toBe(wheel.z < 0 ? 0.5 : 0);
        expect(wheel.stroke).toBeGreaterThan(0);
        const owner = wheel.station + ".tyre";
        const tyre = parts.get(owner);
        if (!tyre) throw Error("Missing measured tyre");
        const axis = roll?.outputs.find((c) => c.part === owner);
        if (axis?.kind !== "hinge") throw Error("Missing road roll");
        expect(axis.pivot).toEqual([wheel.x, wheel.radius, wheel.z]);
        expect(roll?.outputs.some((c) => c.part === wheel.station + ".rim")).toBe(true);
        expect(roll?.outputs.some((c) => c.part === wheel.station + ".caliper")).toBe(false);
        for (const [i, c] of axis.pivot.entries()) {
          const v = tyre.map((q) => q[i]!);
          expect((Math.max(...v) + Math.min(...v)) / 2).toBeCloseTo(c, 4);
          if (i === 1) expect(Math.min(...v)).toBeCloseTo(0, 5);
        }
      }
      expect(rig.deformation?.closures).toHaveLength(6);
      for (const leaf of rig.deformation!.closures!) {
        const pin = controls.flatMap((c) => c.outputs).find((o) => o.part === leaf.parts[0]);
        expect(pin).toMatchObject({ kind: "hinge", pivot: leaf.pivot, axis: leaf.axis });
      }
      for (const name of ["leftFrontDoor", "rightFrontDoor", "leftRearDoor", "rightRearDoor"]) {
        const ids = controls.find((c) => c.id === name)?.outputs.map((o) => o.part);
        expect(ids).toContain(name + ".glass");
        if (lod !== "far") expect(ids).toContain(name + ".card");
      }
      expect(
        controls.find((c) => c.id === "hood")?.outputs.every((o) => o.part.startsWith("bonnet")),
      ).toBe(true);
      expect(
        controls.find((c) => c.id === "trunk")?.outputs.every((o) => o.part.startsWith("boot")),
      ).toBe(true);
      expect(parts.has("engineBay.engine.cover")).toBe(true);
      expect(parts.has("cargoWell")).toBe(true);
    }
  },
  20000,
);

it("inspects real Survey faces and an independently crushable six-leaf body", async () => {
  const vehicle = await build(checkedGalleryValues(card, { ...stock, destructible: true }), {
    geometryQuality: "high",
  });
  expect(vehicle.fracture).toBeDefined();
  expect(createGalleryDamageSession(vehicle).scale).toBe(vehicle.fracture?.scale);
  expect(vehicle.emissionControls?.map((c) => c.path?.[1])).toEqual(
    expect.arrayContaining(["left", "right", "rear", "headlights", "reverse", "instruments"]),
  );
  const raw = await build(stock, { geometryQuality: "high" });
  const parts = inventory(raw);
  for (const [id, count] of [
    ["body", 784],
    ["bonnet", 522],
    ["boot", 192],
    ["engineBay", 511],
    ["cargoWell", 286],
    ["frontLeft.tyre", 456],
    ["frontLeft.rim", 648],
  ] as const)
    expect(parts.get(id)?.length, id).toBe(count * 3);
  const controls = raw.mechanisms!.controls;
  const fuel = controls.find((c) => c.id === "fuelDoor");
  expect(fuel?.outputs.map((o) => o.part)).toEqual(["fuelFlap"]);
  const steering = controls
    .find((c) => c.id === "steer")!
    .outputs.find((o) => o.part === "cabin.dash.steering");
  const wheel = vehicleChassis(raw)!.seats.find((s) => s.steering)!.steering!;
  expect(steering).toMatchObject({ kind: "hinge", pivot: wheel.hub });
  expect(
    controls
      .find((c) => c.id === "leftFrontDoor")
      ?.outputs.some((o) => o.part === "leftFrontDoor.mirror.glass"),
  ).toBe(true);
}, 15000);

it("resamples only Survey fabrication, never the axle or outer hull", async () => {
  const counts: number[] = [];
  for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
    const model = await build(stock, { geometryQuality });
    counts.push(measure(model).triangles);
    expect(vehicleChassis(model)?.wheels[0]?.radius).toBe(0.3);
  }
  expect([...new Set(counts)].sort((a, b) => a - b)).toEqual(counts);
});

it("transforms actual Survey lids, glazing and a wheel rim through the live mechanism reducer", async () => {
  const model = await build(stock, { geometryQuality: "standard" });
  const parts = inventory(model);
  if (!model.mechanisms) throw Error("Unable to edit Survey hinges");
  const state = createMechanismState(model.mechanisms);
  for (const c of model.mechanisms.controls)
    if (["hood", "trunk", "leftFrontDoor", "roll"].includes(c.id)) {
      state.setTarget(c, c.id === "roll" ? 0.25 : 1, 0);
    }
  const frame = state.poses(90);
  function changed(id: string) {
    const pose = frame.find((s) => s.part === id),
      vertices = parts.get(id);
    if (!pose || !vertices) throw Error("Missing posed " + id);
    return vertices.map(([x, y, z]) =>
      applyPose([x!, y!, z!], { position: pose.translation, rotation: pose.rotation }),
    );
  }
  expect(Math.max(...changed("bonnet").map((p) => p[1]))).toBeGreaterThan(1.65);
  expect(Math.max(...changed("boot").map((p) => p[1]))).toBeGreaterThan(1.4);
  expect(Math.max(...changed("leftFrontDoor.glass").map((p) => p[0]))).toBeGreaterThan(1.42);
  const wheel = vehicleChassis(model)!.wheels.find((w) => w.station === "frontLeft")!;
  const original = parts.get("frontLeft.rim")!;
  const quarter = changed("frontLeft.rim");
  let error = 0,
    moved = 0;
  for (const [i, [x, y, z]] of quarter.entries()) {
    const v = original[i]!;
    moved = Math.max(moved, Math.hypot(y - v[1]!, z - v[2]!));
    error = Math.max(
      error,
      Math.abs(x - v[0]!),
      Math.abs(y - wheel.radius + v[2]! - wheel.z),
      Math.abs(z - wheel.z - v[1]! + wheel.radius),
    );
  }
  expect(error).toBeLessThan(0.00001);
  expect(moved).toBeGreaterThan(0.23);
});

it("leaves a continuous opaque Survey boot well rather than a second fixed lid", async () => {
  const model = await build(stock, { geometryQuality: "standard" });
  const parts = inventory(model);
  // Cast through the middle of the opening, away from folded gutters and wheel wells.
  // A false fixed parcel shelf or duplicate lid over the well fails this check.
  for (const x of [-0.235, -0.045, 0.173])
    for (const z of [-1.789, -1.57, -1.433]) {
      const hits: { part: string; y: number }[] = [];
      for (const [part, verts] of parts) {
        if (part === "boot" || part.startsWith("boot.")) continue;
        for (let i = 0; i < verts.length; i += 3) {
          const a = verts[i]!,
            b = verts[i + 1]!,
            c = verts[i + 2]!;
          const u = b[0]! - a[0]!,
            v = b[2]! - a[2]!,
            w = c[0]! - a[0]!,
            r = c[2]! - a[2]!;
          const det = u * r - v * w;
          if (Math.abs(det) < 1e-12) continue;
          const s = ((x - a[0]!) * r - (z - a[2]!) * w) / det;
          const t = ((z - a[2]!) * u - (x - a[0]!) * v) / det;
          if (s >= 0 && t >= 0 && s + t <= 1)
            hits.push({ part, y: a[1]! + s * (b[1]! - a[1]!) + t * (c[1]! - a[1]!) });
        }
      }
      const first = hits.sort((a, b) => b.y - a.y)[0];
      expect(first?.part).toBe("cargoWell");
      expect(first?.y).toBeCloseTo(0.4702, 4);
    }
});

it("cuts the Survey lamps at the compartment boundaries and keeps passive glass unpowered", async () => {
  const car = await build(stock, { geometryQuality: "ultra" });
  const parts = inventory(car);
  const lenses = car.meshes.find((m) => m.material === "automobiles:finish-lens");
  expect(lenses?.opacity).toBeLessThan(1);
  expect(lenses?.color[0]).toBeCloseTo(lenses?.color[1] ?? 0, 1);
  for (const side of ["left", "right"]) {
    const limits = (id: string, axis: number) => {
      const p = parts.get(id)!.map((v) => Math.abs(v[axis]!));
      return [Math.min(...p), Math.max(...p)];
    };
    const a = limits("front." + side, 0);
    const b = limits("front." + side + ".indicator", 0);
    expect(a[1]).toBeCloseTo(0.587, 4);
    expect(b[0]).toBeCloseTo(a[1]!, 5);
    const rear = "rear." + side;
    const reverse = limits(rear + ".reverse", 0);
    expect(reverse[0]).toBeCloseTo(0.441, 4);
    expect(reverse[1]).toBeCloseTo(0.535, 4);
    expect(limits(rear + ".indicator", 0)[0]).toBeCloseTo(reverse[1]!, 5);
    expect(limits(rear + ".indicator", 1)[1]).toBeCloseTo(0.658, 4);
    expect(limits(rear + ".reverse", 1)[1]).toBeCloseTo(0.658, 4);
  }
  for (const circuit of ["headlights", "reverse", "left", "right"]) {
    const c = car.emissionControls?.find((s) => s.path?.[1] === circuit);
    expect(c?.initial).toBe(0);
    expect(c?.coldReflectance).toBeGreaterThan(0.5);
    expect(c?.ratings?.some((v) => v.material === "automobiles:finish-lens")).toBe(false);
  }
  expect(parts.get("frontLeft.tyre")).toHaveLength(456 * 3 * 4);
  const rim = parts.get("frontLeft.rim")!;
  expect(rim).toHaveLength(648 * 3 * 4);
  expect(rim.every((q) => q.every(Number.isFinite))).toBe(true);
});
