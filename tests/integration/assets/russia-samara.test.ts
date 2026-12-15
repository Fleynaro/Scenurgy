import { Vector3, Quaternion } from "@babylonjs/core/Maths/math.vector";
import type { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import { decodeVaz2108, russiaManifest } from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/gallery";
import { vehicleChassis, compileVehicleDrive } from "@scenurgy/vehicles-pack/motion";
import { it, expect } from "vitest";
import { measure } from "../../../apps/client/gallery/catalog";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { calibrate, type DriveRig } from "../../../apps/client/games/drive/physics-contract";
import { Tyres } from "../../../apps/client/games/drive/physics-tyres";
import { resolveRoadCard } from "../../../apps/client/games/drive/providers";
import { buildDriveVehicle } from "../../../apps/client/games/drive/vehicle";
import { axisHit } from "./starship-probes";

const id = "russia/vaz-2108";
const card = resolveRoadCard(id);
if (!card.buildGeometry) throw Error("No measured Samara card");
const draw = card.buildGeometry.bind(card);
const stock = checkedGalleryValues(card, card.presets[0]?.values);

it("publishes the separate three-door card and rejects saloon pins", () => {
  expect(gallery.find((c) => c.id === "vaz-2108")?.fields).toEqual(card.fields);
  expect(russiaManifest.symbols.filter((s) => s.id === "russia:vaz2108")).toHaveLength(1);
  expect(() => decodeVaz2108({ bodyStyle: "wagon" })).toThrow();
  expect(() => decodeVaz2108({ offset: 19 })).toThrow();
  expect(() => decodeVaz2108({ diameter: 576 })).toThrow();
});

it.each(card.presets)(
  "keeps its survey, linked glass, cargo and live seats through LOD: $name",
  async ({ values }) => {
    let previous = Infinity;
    for (const lod of ["near", "mid", "far"]) {
      const model = await draw(checkedGalleryValues(card, { ...values, lod }), {
        geometryQuality: "ultra",
      });
      const { triangles } = measure(model);
      expect(triangles).toBeLessThan(previous);
      previous = triangles;
      const rig = vehicleChassis(model),
        controls = model.mechanisms?.controls;
      if (!rig || !controls) throw Error("Missing running gear");
      expect(rig.seats).toHaveLength(4);
      const entry = rig.seats.find((s) => s.steering);
      expect(entry?.entryDoor).toBe("leftFrontDoor");
      expect(rig.deformation?.closures).toHaveLength(4);
      expect(rig.wheels).toHaveLength(4);
      expect(rig.halfLength * 2).toBeCloseTo(4.006, 6);
      expect(rig.halfWidth * 2).toBeCloseTo(1.65, 6);
      expect(rig.height).toBeCloseTo(1.402 + Number(values.ride) / 1000, 6);
      const offset =
        Math.max(
          Number(values.tyreWidth) / 2 - 95,
          Math.min(Number(values.offset), 120 - Number(values.tyreWidth) / 2),
        ) / 1000;
      for (const w of rig.wheels) {
        const front = w.z > 0;
        expect(w.z).toBeCloseTo(front ? 1.218 : -1.242, 6);
        expect(Math.abs(w.x)).toBeCloseTo((front ? 0.7 : 0.685) + offset, 6);
        expect(w.driveShare).toBe(front ? 0.5 : 0);
      }
      expect(
        controls
          .filter((c) => c.id.endsWith("Door"))
          .map((c) => c.id)
          .sort(),
      ).toEqual(["leftFrontDoor", "rightFrontDoor"]);
      const targets = (id: string) =>
        controls.find((c) => c.id === id)?.outputs.map((o) => o.part) ?? [];
      expect(targets("leftFrontDoor")).toEqual(
        expect.arrayContaining(["leftFrontDoor", "cabin.left.front", "cabin.left.mirror"]),
      );
      expect(targets("leftFrontDoor")).not.toContain("cabin.left.rear");
      expect(targets("trunk")).toEqual(expect.arrayContaining(["boot", "cabin.backlight"]));
      expect(targets("trunk").some((k) => /^(rear|cargoWell|tailPanel)/.test(k))).toBe(false);
      expect(targets("hood")).toContain("bonnet");
      expect(targets("hood").some((k) => k.startsWith("engineBay"))).toBe(false);
      expect(calibrate(rig, {}).massKg).toBe(values.massKg);
    }
  },
  20000,
);

it("keeps the removed spare cover, transverse drive, electrical circuits and fracture semantics independently editable", async () => {
  const values = checkedGalleryValues(card, {
    ...stock,
    hoodDetail: "scoop",
    roof: "panorama",
    rimInches: 17,
    ride: -55,
    diameter: 555,
    tyreWidth: 215,
    offset: 18,
    spareCover: false,
    toolkit: true,
    parcelShelf: "speakers",
    strutBrace: true,
    intake: "box",
    destructible: true,
    mirrorPair: false,
    fogLights: true,
    powered: true,
  });
  const model = await draw(values, { geometryQuality: "ultra" });
  const parts = model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]);
  expect(parts).toEqual(
    expect.arrayContaining([
      "cargoWell.tools",
      "cargoWell.spare",
      "cargoWell.shelf.left",
      "engineBay.gearbox",
      "engineBay.engine.cover",
      "engineBay.brace",
      "engineBay.intake",
      "engineBay.hoses",
      "engineBay.battery",
      "boot.wiper",
    ]),
  );
  expect(parts).not.toContain("cabin.right.mirror");
  expect(model.emissionControls?.map((c) => c.path?.[1])).toEqual(
    expect.arrayContaining([
      "headlights",
      "left",
      "right",
      "rear",
      "reverse",
      "fog",
      "instruments",
    ]),
  );
  expect(createGalleryDamageSession(model).scale).toBe(model.fracture?.scale);
  expect(vehicleChassis(model)?.wheels.every((w) => Math.abs(w.x) + 0.215 / 2 < 0.825)).toBe(true);
  const counts: number[] = [];
  for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
    const raw = await draw(stock, { geometryQuality });
    expect(raw.fracture).toBeUndefined();
    counts.push(measure(raw).triangles);
  }
  expect([...new Set(counts)].sort((a, b) => a - b)).toEqual(counts);
}, 20000);

/** @param rig - Real chassis. @returns The actual forward impulse per contact
 * at one loaded street tick. No acceleration inferred from display metadata. */
function propulsion(rig: DriveRig) {
  const tune = calibrate(rig, {});
  const tyres = new Tyres(rig, tune, new Vector3(0, 0.51, 0), 0);
  const efforts: number[] = [];
  const sink = {
    getAngularVelocityToRef(v: Vector3) {
      v.setAll(0);
    },
    applyImpulse(impulse: Vector3) {
      efforts.push(impulse.z);
    },
  } as unknown as PhysicsBody;
  expect(
    tyres.read(
      { sample: (x, z) => ({ x, y: 0, z, nx: 0, ny: 1, nz: 0, kind: "road" }), nearby() {} },
      Vector3.Zero(),
      new Vector3(0, -0.022, 0),
      Quaternion.Identity(),
    ),
  ).toBe(true);
  tyres.apply(1 / 120, sink, Vector3.Zero(), { throttle: 1, steering: 0 }, 0, {}, 0);
  return efforts;
}

it("puts propulsion exclusively on loaded front tyres, preserving equal allocation for unmarked rigs", async () => {
  const car = await buildDriveVehicle(stock, "eco", 3, id, true);
  expect(car.crew).toHaveLength(4);
  expect(car.boardingDoor).toBe("leftFrontDoor");
  if (!car.model.mechanisms) throw Error("Missing vehicle controls");
  expect(compileVehicleDrive(car.model.mechanisms).stations.size).toBe(4);
  const rig = car.rig;
  const efforts = propulsion(rig);
  expect(efforts).toHaveLength(4);
  for (const [i, w] of rig.wheels.entries())
    if (w.z > 0) expect(efforts[i]).toBeGreaterThan(0);
    else expect(efforts[i]).toBe(0);
  const legacy = {
    ...rig,
    wheels: rig.wheels.map(({ station, x, z, radius, stroke }) => ({
      station,
      x,
      z,
      radius,
      stroke,
    })),
  };
  const split = (fractions: number[]) => ({
    ...rig,
    wheels: rig.wheels.map((w, i) => ({ ...w, driveShare: fractions[i] ?? 0 })),
  });
  expect(propulsion(legacy)).toEqual(propulsion(split([0.25, 0.25, 0.25, 0.25])));
  expect(() => calibrate(split([0.6, 0.6, 0, 0]), {})).toThrow();
  expect(() => calibrate(split([1.25, -0.25, 0, 0]), {})).toThrow();
  expect(() => calibrate(split([0.5, 0.5, NaN, 0]), {})).toThrow();
}, 20000);

it("fractures the glazed hatch and bends the pressing independently of its fixed rear panel", async () => {
  const raw = await draw(checkedGalleryValues(card, { ...stock, destructible: true, lod: "far" }), {
    geometryQuality: "standard",
  });
  const session = createGalleryDamageSession(bindMechanisms(raw));
  const pane = session.pick([0.24, 1.19, -4], [0, 0, 1]);
  if (!pane) throw Error("Missing rear glass");
  expect(pane.part).toBe("cabin.backlight");
  expect(session.impact(pane, 0.27, 0.47).removed).toBeGreaterThan(0);
  const steel = session.pick([-0.39, 0.824, -4], [0, 0, 1]);
  if (!steel) throw Error("Missing rear stamping");
  expect(steel.part).toBe("boot");
  expect(session.deform(steel, 0.49).changed.length).toBeGreaterThan(0);
}, 20000);

it.each([
  { diameter: 575, ride: 0, tyreWidth: 165, offset: 0 },
  { diameter: 605, ride: -55, tyreWidth: 215, offset: -25 },
  { diameter: 555, ride: 20, tyreWidth: 215, offset: 18 },
])(
  "shields the header and keeps wheel openings clear of the luggage floor at $diameter mm",
  async (dimensions) => {
    const model = await draw(checkedGalleryValues(card, { ...stock, ...dimensions }), {
      geometryQuality: "standard",
    });
    const rig = vehicleChassis(model);
    if (!rig) throw Error("No road contacts");
    const surfaces = model.meshes.flatMap((mesh) =>
      (mesh.surfaces ?? [{ part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length }]).map(
        (range) => ({ mesh, range, part: range.part, appearance: mesh.material }),
      ),
    );
    for (const x of [-0.49, 0, 0.49]) expect(axisHit(surfaces, x, 0.192, 1, 1)?.part).toBe("cabin");
    // Sweep the inner wheel volume, not just its outside silhouette.
    // In particular the load shelf must not bisect the high sidewall.
    const shell = surfaces.filter(
      (s) =>
        s.part.startsWith("engineBay") ||
        s.part.startsWith("cargoWell") ||
        s.part.startsWith("cabin."),
    );
    for (const w of rig.wheels) {
      const side = w.x > 0 ? 1 : -1;
      const inner = Math.abs(w.x) - dimensions.tyreWidth / 2000;
      expect(Math.abs(w.x) + dimensions.tyreWidth / 2000).toBeLessThanOrEqual(0.821);
      expect(inner).toBeGreaterThan(0.587);
      for (const [vertical, ahead] of [
        [0.37, 0],
        [0.64, 0.22],
        [0.76, -0.21],
        [0.9, 0],
      ] as const) {
        const hit = axisHit(
          shell,
          (1 + vertical) * w.radius,
          w.z + ahead * w.radius,
          0,
          side,
          side * (Math.abs(w.x) + dimensions.tyreWidth / 2000),
        );
        if (hit) expect(hit.height * side, hit.part).toBeLessThan(inner);
      }
    }
  },
  20000,
);
