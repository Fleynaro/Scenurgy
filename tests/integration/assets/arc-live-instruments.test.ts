import { expect, it } from "vitest";
import { availableCameraLocations } from "../../../packages/asset-sdk/gallery-camera";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import { arc170Gallery as card } from "../../../asset-packs/star-wars/spacecraft/ships/arc-170/gallery";
import { decodeArc170Parameters } from "../../../asset-packs/star-wars/spacecraft/ships/arc-170/parameters";

/** Read actual material-range owners, not the physical slot name of the merged shell. */
const owners = (model: GalleryModel) =>
  model.meshes.flatMap(
    (m) =>
      m.surfaces?.map((s) => ({ id: s.sourcePart ?? s.part, n: s.indexCount })) ?? [
        { id: m.part, n: m.indices.length },
      ],
  );
it("fits three readable glass faces to only the forward ARC-170 station, retaining historic recipes", async () => {
  const build = (lod: string, detailedCockpit: boolean, interior = true) =>
    card.buildGeometry(
      { ...card.presets[0]!.values, astromech: false, lod, detailedCockpit, interior },
      { geometryQuality: "ultra" },
    );
  expect(decodeArc170Parameters({})).toEqual(decodeArc170Parameters({ detailedCockpit: false }));
  expect(decodeArc170Parameters({})).not.toHaveProperty("detailedCockpit");
  const detailed = await build("near", true),
    parts = owners(detailed);
  for (const name of ["radar", "systems", "target"]) {
    const screens = parts.filter((s) => s.id.endsWith("pilot.live.screen." + name));
    expect(screens).toHaveLength(1);
    expect(screens[0]?.n).toBe(6);
  }
  for (const suffix of [
    "stick",
    "stick.grip",
    "throttle",
    "throttle.grip",
    "lamp.damage",
    "lamp.threat",
    "lamp.boost",
    "lamp.brake",
    "lamp.fire",
  ])
    expect(parts.some((s) => s.id.endsWith("pilot.live." + suffix))).toBe(true);
  expect(parts.some((s) => s.id.includes("navigator.live."))).toBe(false);
  expect(parts.some((s) => s.id.endsWith("navigator.display"))).toBe(true);
  expect(availableCameraLocations(detailed).map((c) => c.id)).toContain("arc-forward-instruments");
  for (const m of [
    await build("near", false),
    await build("far", true),
    await build("near", true, false),
  ])
    expect(owners(m).some((s) => s.id.includes(".live."))).toBe(false);
}, 24000);
