import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import { decodeVaz2114, russiaManifest } from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/gallery";
import { vehicleChassis, compileVehicleDrive } from "@scenurgy/vehicles-pack/motion";
import { it, expect } from "vitest";
import { measure } from "../../../apps/client/gallery/catalog";
import { resolveRoadCard } from "../../../apps/client/games/drive/providers";
import { buildDriveVehicle } from "../../../apps/client/games/drive/vehicle";
const id = "russia/vaz-2114",
  card = resolveRoadCard(id);
if (!card.buildGeometry) throw Error("No Samara II card");
const draw = card.buildGeometry.bind(card);
it("offers both coachworks on one Samara II card in Models and Drive", () => {
  expect(gallery.filter((c) => c.id === "vaz-2114").map((c) => c.fields)).toEqual([card.fields]);
  expect(gallery.find((c) => c.id === "vaz-2115")).toBeUndefined();
  expect(russiaManifest.symbols.filter((s) => s.id === "russia:vaz2114")).toHaveLength(1);
  expect(card.presets[1]?.name).toContain("2115");
  expect(() => decodeVaz2114({ bodyStyle: "wagon" })).toThrow();
  expect(() => decodeVaz2114({ offset: 19 })).toThrow();
});
it.each(card.presets)(
  "keeps actual axles, doors, rear light ownership and drawings through every LOD: $name",
  async ({ values }) => {
    let previous = Infinity;
    const sedan = values.bodyStyle === "sedan",
      length = sedan ? 4.33 : 4.122,
      width = sedan ? 1.62 : 1.65;
    const offset =
      Math.min(Number(values.offset), width * 500 - 709 - Number(values.tyreWidth) / 2) / 1000;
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
      expect(rig.halfLength * 2).toBeCloseTo(length, 6);
      expect(rig.halfWidth * 2).toBeCloseTo(width, 6);
      expect(rig.height).toBeCloseTo((sedan ? 1.42 : 1.402) + Number(values.ride) / 1000, 6);
      for (const w of rig.wheels) {
        const front = w.z > 0;
        expect(w.z).toBeCloseTo(length / 2 - (front ? 0.86 : 3.32), 6);
        expect(Math.abs(w.x)).toBeCloseTo((front ? 0.7 : 0.685) + offset, 6);
        expect(w.driveShare).toBe(front ? 0.5 : 0);
      }
      expect(rig.seats).toHaveLength(4);
      expect(rig.deformation?.closures).toHaveLength(6);
      expect(
        controls
          .filter((c) => c.id.endsWith("Door"))
          .map((c) => c.id)
          .sort(),
      ).toEqual(["leftFrontDoor", "leftRearDoor", "rightFrontDoor", "rightRearDoor"]);
      const parts = (id: string) =>
        controls.find((c) => c.id === id)?.outputs.map((o) => o.part) ?? [];
      expect(parts("leftFrontDoor")).toContain("cabin.left.mirror");
      expect(parts("leftRearDoor")).toContain("cabin.left.rear");
      expect(parts("leftRearDoor")).not.toContain("cabin.left.quarter");
      expect(parts("trunk")).toContain("boot");
      expect(parts("trunk").includes("cabin.backlight")).toBe(!sedan);
      expect(parts("trunk").includes("boot.lightBar")).toBe(sedan);
      expect(parts("trunk").includes("boot.spoiler")).toBe(values.rearWing !== "none");
      expect(parts("trunk").some((p) => /^(rear|cargoWell|tailPanel)/.test(p))).toBe(false);
      expect(parts("hood")).toContain("bonnet");
      expect(parts("hood").some((p) => p.startsWith("engineBay"))).toBe(false);
    }
  },
  30000,
);
it.each([0, 1])(
  "puts the driver and passengers on the four matching ports; tests steering, fracture, bay and luggage for %i",
  async (index) => {
    const pins = checkedGalleryValues(card, {
      ...card.presets[index]?.values,
      ride: -55,
      diameter: 555,
      rimInches: 17,
      tyreWidth: 215,
      offset: 18,
      parcelShelf: "speakers",
      spareCover: false,
      strutBrace: true,
      toolkit: true,
      powered: true,
      fogLights: true,
      destructible: true,
    });
    const model = await draw(pins, { geometryQuality: "ultra" });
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
        "cabin.dash.cluster.speed",
        "cabin.dash.cluster.rpm",
      ]),
    );
    expect(parts).not.toContain("cargoWell.floor");
    expect(createGalleryDamageSession(model).scale).toBe(model.fracture?.scale);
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
    const car = await buildDriveVehicle(pins, "eco", 3, id, true);
    expect(car.crew).toHaveLength(4);
    expect(car.boardingDoor).toBe("leftFrontDoor");
    if (!car.model.mechanisms) throw Error("Missing wheel ports");
    expect(compileVehicleDrive(car.model.mechanisms).stations.size).toBe(4);
  },
  30000,
);
it("keeps transparent turn lenses electrified and moves the dropped receiver clear of the fixed wing optics", async () => {
  for (const preset of card.presets.slice(0, 2)) {
    const sedan = preset.values.bodyStyle === "sedan";
    const raw = await draw(
      checkedGalleryValues(card, { ...preset.values, clearSignals: true, powered: false }),
      { geometryQuality: "standard" },
    );
    for (const side of ["left", "right"]) {
      const lamp = raw.emissionControls?.find((control) => control.path?.[1] === side);
      expect(lamp?.parts).toEqual(
        expect.arrayContaining([
          "rear." + side + ".indicator",
          "front." + side + ".indicator",
          "front." + side + "Repeater",
        ]),
      );
      expect(lamp?.initial).toBe(0);
    }
    const rig = vehicleChassis(raw);
    const lid = rig?.deformation?.closures?.find((c) => c.parts.includes("boot"));
    const beams = rig?.finishDamage?.assemblies
      .filter((a) => a.kind === "lamp")
      .flatMap((a) => a.parts);
    expect(beams).toContain("rear.right");
    expect(beams).toContain("rear.left");
    expect(beams).toContain(sedan ? "boot.right" : "rear.right.reverse");
    expect(beams).toContain(sedan ? "boot.left" : "rear.left.reverse");
    expect(lid?.latch[1]).toBeCloseTo(sedan ? 0.57 : 0.73, 1);
    expect(raw.fracture).toBeUndefined();
  }
});
