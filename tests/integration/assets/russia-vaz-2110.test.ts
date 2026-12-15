import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { checkedGalleryValues, type GalleryModel } from "@scenurgy/asset-sdk";
import { decodeVaz2110, russiaManifest } from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/gallery";
import { vehicleChassis, compileVehicleDrive } from "@scenurgy/vehicles-pack/motion";
import { it, expect } from "vitest";
import { measure } from "../../../apps/client/gallery/catalog";
import { resolveRoadCard } from "../../../apps/client/games/drive/providers";
import { buildDriveVehicle } from "../../../apps/client/games/drive/vehicle";

const id = "russia/vaz-2110";
const card = resolveRoadCard(id);
if (!card.buildGeometry) throw Error("Missing Lada 110 family");
const build = card.buildGeometry.bind(card);
const stock = checkedGalleryValues(card, card.presets[0]?.values);

// Inspect the emitted surfaces as well as the chassis metadata; a changed
// bumper return or a mirror specified by its centre would escape a rig check.
/** @param model - Live assembly. @param owner - Exact semantic part.
 * @param axis - Lateral, vertical or longitudinal. @returns Extremes in metres. */
function extent(model: GalleryModel, owner: string, axis: 0 | 1 | 2) {
  let lo = Infinity,
    hi = -Infinity;
  for (const mesh of model.meshes)
    for (const face of mesh.surfaces ?? [])
      if (face.part === owner) {
        for (let i = face.firstIndex; i < face.firstIndex + face.indexCount; i++) {
          const v = mesh.indices[i];
          if (v === undefined) throw Error("Missing index");
          const x = mesh.positions[3 * v + axis];
          if (x === undefined || !Number.isFinite(x)) throw Error("Invalid vertex");
          lo = Math.min(lo, x);
          hi = Math.max(hi, x);
        }
      }
  if (lo > hi) throw Error("No geometry at " + owner);
  return { lo, hi };
}

it("installs a distinct provider, not one card per rear or a relabelled Samara", () => {
  expect(gallery.find((c) => c.id === "vaz-2110")?.fields).toEqual(card.fields);
  expect(russiaManifest.symbols.filter((s) => s.id === "russia:vaz2110")).toHaveLength(1);
  expect(() => decodeVaz2110({ bodyStyle: "liftback" })).toThrow();
  expect(() => decodeVaz2110({ offset: 16 })).toThrow();
  expect(() => decodeVaz2110({ diameter: 578 })).toThrow();
});

it.each(card.presets)(
  "keeps the wheelbase, envelope and live closures across LOD: $name",
  async ({ values }) => {
    let previous = Infinity;
    const wagon = values.bodyStyle === "wagon",
      sedan = values.bodyStyle === "sedan";
    const half = (wagon ? 4.285 : sedan ? 4.265 : 4.17) / 2;
    for (const lod of ["near", "mid", "far"]) {
      const model = await build(checkedGalleryValues(card, { ...values, lod }), {
        geometryQuality: "ultra",
      });
      const triangles = measure(model).triangles;
      expect(triangles).toBeLessThan(previous);
      previous = triangles;
      const rig = vehicleChassis(model),
        controls = model.mechanisms?.controls;
      if (!rig || !controls) throw Error("No running gear");
      expect(rig.seats).toHaveLength(4);
      expect(rig.seats.find((s) => s.steering)?.entryDoor).toBe("leftFrontDoor");
      expect(rig.deformation?.closures).toHaveLength(values.sideDoors === "two" ? 4 : 6);
      expect(rig.halfLength).toBeCloseTo(half, 6);
      expect(rig.halfWidth).toBeCloseTo(0.84, 6);
      expect(rig.height).toBeCloseTo((wagon ? 1.46 : 1.42) + Number(values.ride) / 1000, 6);
      expect(extent(model, "front", 2).hi).toBeCloseTo(half, 6);
      expect(extent(model, "rear", 2).lo).toBeCloseTo(-half, 6);
      expect(extent(model, "cabin.left.mirror", 0).hi).toBeCloseTo(0.9375, 3);
      expect(extent(model, "cabin.right.mirror", 0).lo).toBeCloseTo(-0.9375, 3);
      expect(rig.wheels).toHaveLength(4);
      for (const w of rig.wheels) {
        const front = w.z > 0;
        expect(w.z).toBeCloseTo(half - 0.829 - (front ? 0 : 2.492), 6);
        expect(Math.abs(w.x)).toBeCloseTo((front ? 0.7 : 0.685) + Number(values.offset) / 1000, 6);
        expect(w.driveShare).toBe(front ? 0.5 : 0);
      }
      const targets = (key: string) =>
        controls.find((c) => c.id === key)?.outputs.map((o) => o.part) ?? [];
      expect(targets("leftFrontDoor")).toEqual(
        expect.arrayContaining(["leftFrontDoor", "cabin.left.front", "cabin.left.mirror"]),
      );
      expect(targets("leftFrontDoor")).not.toContain("cabin.left.rear");
      expect(targets("trunk")).toContain("boot");
      expect(targets("trunk").includes("cabin.backlight")).toBe(!sedan);
      expect(targets("trunk").includes("boot.reflex")).toBe(!sedan);
      if (values.bodyStyle === "hatchback" && values.spoiler !== "none")
        expect(targets("trunk")).toContain("boot.wing");
      if (values.sideDoors === "four") {
        const rear = extent(model, "leftRearDoor", 2);
        expect(rear.hi - rear.lo).toBeCloseTo(0.89, 2);
      }
      expect(targets("trunk").some((k) => /^(cargoWell|rear|tailPanel)/u.test(k))).toBe(false);
      expect(targets("hood")).toContain("bonnet");
      expect(targets("hood").some((k) => k.startsWith("engineBay"))).toBe(false);
    }
  },
  20000,
);

it("combines independent trim, suspension, tyre and hardware controls without changing families", async () => {
  const values = checkedGalleryValues(card, {
    ...stock,
    bodyStyle: "wagon",
    sideDoors: "two",
    waistStrip: "painted",
    headlamps: "twinRound",
    indicators: "amber",
    bonnetGrille: "mesh",
    ride: -45,
    tyreWidth: 205,
    offset: 15,
    diameter: 560,
    rimInches: 17,
    intake: "sport",
    strutBrace: true,
    toolkit: true,
    spareWheel: true,
    parcelShelf: false,
    rearWiper: false,
    destructible: true,
    fogLights: true,
    powered: true,
  });
  const model = await build(values, { geometryQuality: "ultra" });
  const parts = model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]);
  expect(parts).toEqual(
    expect.arrayContaining([
      "cargoWell.tools",
      "cargoWell.spare",
      "engineBay.gearbox",
      "engineBay.engine.cover",
      "engineBay.brace",
      "engineBay.intake",
      "engineBay.hoses",
      "engineBay.battery",
      "cabin.dash.cluster",
      "leftFrontDoor.moulding",
      "boot.reflex",
    ]),
  );
  expect(parts).not.toContain("cargoWell.shelf");
  expect(parts).not.toContain("boot.wiper");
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
  const counts: number[] = [];
  for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
    const raw = await build(stock, { geometryQuality });
    expect(raw.fracture).toBeUndefined();
    counts.push(measure(raw).triangles);
  }
  expect([...new Set(counts)].sort((a, b) => a - b)).toEqual(counts);
}, 20000);

it.each(["sedan", "wagon", "hatchback"])(
  "boards and binds four occupants to the %s frame",
  async (bodyStyle) => {
    const car = await buildDriveVehicle({ ...stock, bodyStyle }, "eco", 3, id, true);
    expect(car.crew).toHaveLength(4);
    expect(car.boardingDoor).toBe("leftFrontDoor");
    if (!car.model.mechanisms) throw Error("Missing vehicle controls");
    expect(compileVehicleDrive(car.model.mechanisms).stations.size).toBe(4);
    expect(car.rig.wheels.filter((w) => w.driveShare)).toHaveLength(2);
  },
  20000,
);
