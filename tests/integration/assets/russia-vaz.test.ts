import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { it, expect } from "vitest";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import { russiaManifest, decodeVaz2105 } from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/automobiles/gallery";
import { vehicleChassis } from "@scenurgy/vehicles-pack/motion";
import { measure, discover } from "../../../apps/client/gallery/catalog";
const card = gallery.find((c) => c.id === "vaz-2105");
if (!card || !card.buildGeometry) throw Error("Missing saloon");
const build = card.buildGeometry.bind(card);
const stock = checkedGalleryValues(card, card.presets[0]?.values);
it("installs one automobile with unique vocabulary and no preset dispatch", async () => {
  const ids = russiaManifest.symbols.map((s) => s.id);
  expect(new Set(ids).size).toBe(ids.length);
  const { catalog } = await discover({
    "/asset-packs/russia/gallery.ts": () => import("@scenurgy/russia-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  expect(catalog.items.filter((c) => c.key === "russia/vaz-2105")).toHaveLength(1);
  expect(() => decodeVaz2105({ profile: "stock" })).toThrow();
  expect(() => decodeVaz2105({ tyreWidth: 161 })).toThrow();
});
it.each(card.presets)(
  "keeps the same drive and closure hardpoints at each LOD: $name",
  async ({ values }) => {
    let previous = Infinity;
    for (const lod of ["near", "mid", "far"]) {
      const model = await build(checkedGalleryValues(card, { ...values, lod }), {
        geometryQuality: "ultra",
      });
      const { triangles } = measure(model);
      const names = model.mechanisms?.controls.map((c) => c.id);
      expect(names).toEqual(
        expect.arrayContaining([
          "hood",
          "trunk",
          "roll",
          "steer",
          "leftFrontDoor",
          "leftRearDoor",
          "rightFrontDoor",
          "rightRearDoor",
        ]),
      );
      const hood = model.mechanisms?.controls.find((c) => c.id === "hood");
      expect(hood?.outputs[0]).toMatchObject({ kind: "hinge", radians: 1.18 });
      expect(hood?.outputs.some((o) => o.part.startsWith("engineBay"))).toBe(false);
      expect(triangles).toBeLessThan(previous);
      previous = triangles;
      const frame = vehicleChassis(model);
      expect(frame?.seats).toHaveLength(4);
      const driver = frame?.seats.find((seat) => seat.steering);
      expect(driver?.support[0]).toBeGreaterThan(0);
      expect(driver?.steering?.hub[0]).toBeGreaterThan(0);
      expect(driver?.entryDoor).toBe("leftFrontDoor");
      for (const seat of frame?.seats ?? []) {
        const pin = model.mechanisms?.controls.find((c) => c.id === seat.entryDoor)?.outputs[0];
        if (pin?.kind !== "hinge") throw Error("Missing seat door");
        expect(Math.sign(pin.pivot[0])).toBe(Math.sign(seat.support[0]));
      }
      expect(frame?.wheels).toHaveLength(4);
      expect(frame?.deformation?.closures).toHaveLength(6);
    }
  },
  20000,
);
it("uses the quality pin to refine curves, without changing the car at a distance", async () => {
  const counts: number[] = [];
  for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
    counts.push(measure(await build(stock, { geometryQuality })).triangles);
  }
  expect([...new Set(counts)].sort((a, b) => a - b)).toEqual(counts);
});
it("separates electrical circuits, hinged furniture and fracture stock", async () => {
  const edited = {
    ...stock,
    destructible: true,
    fogLights: true,
    powered: true,
    mirrorPair: false,
    ride: 40,
    tyreWidth: 215,
    rimInches: 17,
    diameter: 615,
    roofGear: "box",
    hoodDetail: "scoop",
    spoiler: "track",
    spokes: 9,
    pleats: 13,
    rimStyle: "mesh",
  };
  const model = await build(checkedGalleryValues(card, edited), { geometryQuality: "ultra" });
  const controls = model.emissionControls?.map((c) => c.path?.[1]);
  expect(controls).toEqual(
    expect.arrayContaining([
      "left",
      "right",
      "rear",
      "headlights",
      "reverse",
      "fog",
      "instruments",
    ]),
  );
  expect(model.fracture).toBeDefined();
  expect(createGalleryDamageSession(model).scale).toBe(model.fracture?.scale);
  const raw = await build(stock, { geometryQuality: "high" });
  expect(raw.fracture).toBeUndefined();
  const station = vehicleChassis(raw)?.wheels;
  if (!station) throw Error("No suspension");
  expect(Math.max(...station.map((w) => w.z)) - Math.min(...station.map((w) => w.z))).toBeCloseTo(
    2.424,
    5,
  );
  const parts = raw.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]);
  expect(parts).toEqual(
    expect.arrayContaining([
      "engineBay.intake",
      "cargoWell.tank",
      "cargoWell.spare",
      "cabin.dash.cluster.speed",
      "cabin.tunnel.gear",
      "cabin.left.pillarC.vent",
    ]),
  );
}, 15000);
it("composes the four-lamp face and a closed luggage trim independently of trim, seed, wheels and cluster", async () => {
  const model = await build(
    checkedGalleryValues(card, {
      ...stock,
      headlamps: "twinRound",
      quarterBars: true,
      waistStrip: "polished",
      capSize: 49,
      cowlVents: true,
      bootLining: "carpet",
      gaugeLayout: "paired",
      grilleRise: 26,
    }),
    { geometryQuality: "high" },
  );
  const parts = model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]);
  expect(parts).toEqual(
    expect.arrayContaining([
      "front.left.high.lens",
      "front.right.high.lens",
      "front.left.low.lens",
      "front.right.low.lens",
      "cargoWell.floor",
      "cargoWell.rightArch",
      "cargoWell.leftArch",
      "boot.carpet",
      "cabin.dash.cluster.fuel",
    ]),
  );
  expect(parts).not.toContain("cargoWell.tank");
  expect(parts).not.toContain("cargoWell.spare");
  expect(parts).not.toContain("cabin.dash.cluster.temperature");
  expect(model.emissionControls?.map((c) => c.path?.[1])).toEqual(
    expect.arrayContaining(["headlights", "high"]),
  );
  const owners = (id: string) =>
    model.mechanisms?.controls.find((c) => c.id === id)?.outputs.map((o) => o.part);
  expect(owners("trunk")).toContain("boot.carpet");
  expect(owners("trunk")).not.toContain("cargoWell.floor");
  expect(owners("roll")).toContain("frontLeft.hub.cover");
  expect(owners("leftFrontDoor")).toEqual(
    expect.arrayContaining(["leftFrontDoor.bright", "cabin.left.front.divider"]),
  );
  expect(owners("leftRearDoor")).not.toContain("leftFrontDoor.bright");
  expect(owners("hood")).toEqual(expect.arrayContaining(["bonnet.crown", "bonnet.leftCowl"]));
  expect(owners("hood")).not.toContain("front.grille.return");
});
