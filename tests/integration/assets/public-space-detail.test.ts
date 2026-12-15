import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type {
  GalleryBuilder,
  GalleryGeometryQuality,
  GalleryModel,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { discover, measure } from "../../../apps/client/gallery/catalog";
import { initialLook } from "../../../apps/client/gallery/wardrobe";
import { buildPreview, discoverWardrobe } from "../../../apps/client/gallery/wardrobe-registry";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { createInteractionPlayer } from "../../../apps/client/gallery/interactions/player";
import { WaterBank } from "../../../apps/client/gallery/rendering/water";

// Real Models discovery, decorators, worker build and address partition.
const registry = await discoverWardrobe(
  discover(
    import.meta.glob<{ default: readonly GalleryBuilder[] }>(
      "../../../asset-packs/public-space/gallery.ts",
    ),
  ),
  {},
);
async function inspect(
  id: string,
  tier?: GalleryGeometryQuality,
  edits: GalleryValues = {},
  preset = 0,
) {
  const item = registry.catalog.items.find((c) => c.key === "public-space/" + id);
  if (!item?.geometryQuality) throw Error("No selectable profile: " + id);
  const look = initialLook(registry.catalog, item, preset);
  return bindMechanisms(
    await buildPreview(
      registry,
      item.key,
      { ...look, values: { ...look.values, ...edits } },
      undefined,
      "hd",
      tier,
    ),
  );
}
function identity(model: GalleryModel) {
  return {
    parts: model.meshes.map((m) => [
      m.part,
      m.material,
      m.surfaces?.map((s) => [s.part, s.slot, s.substance, s.partType]),
    ]),
    mechanisms: model.mechanisms,
    water: model.water,
    emitters: model.emissionControls,
    lights: model.lightControls,
  };
}
function signature(model: GalleryModel) {
  const hash = createHash("sha256");
  for (const m of model.meshes) {
    if (!m.normals) throw Error("Missing normals");
    hash.update(m.positions).update(m.normals).update(m.indices);
  }
  return hash.digest("hex");
}
const all = [
  "fountain",
  "memorial",
  "statue",
  "pergola",
  "street-clock",
  "swing",
  "climbing-frame",
  "sports-goal",
  "basketball-hoop",
];
it.each(all)(
  "realizes close-up profiles without mutating the installed owners of %s",
  async (id) => {
    const plain = await inspect(id);
    let last = 0;
    for (const tier of ["eco", "standard", "high", "ultra"] as const) {
      const m = await inspect(id, tier);
      const { triangles, bytes } = measure(m);
      expect(identity(m)).toEqual(identity(plain));
      expect(triangles).toBeGreaterThan(last);
      expect(triangles).toBeLessThanOrEqual(50000);
      expect(bytes).toBeLessThanOrEqual(8 * 1024 * 1024);
      last = triangles;
      if (tier === "standard") expect(signature(m)).toBe(signature(plain));
    }
    for (const lod of ["mid", "far"]) {
      const distant = await inspect(id, undefined, { lod }, 1);
      expect(signature(await inspect(id, "ultra", { lod }, 1))).toBe(signature(distant));
    }
  },
  30000,
);

it("carries a stopped pump and a displaced distributor while changing profile, not water fill", async () => {
  const near = await inspect("fountain", "eco", { phase: 41, jets: 9 });
  const player = createInteractionPlayer(
    near.mechanisms,
    [],
    () => {},
    undefined,
    near.lightControls,
    undefined,
    near,
  );
  const pump = player.controlForPart("jet0.stream"),
    ring = player.controlForPart("jet0.orifice");
  if (!pump || !ring) throw Error("No installed drive");
  player.target(pump, 0);
  player.target(ring, 0.27);
  player.advance(8);
  const upgraded = await inspect("fountain", "ultra", { phase: 41, jets: 9 });
  const next = createInteractionPlayer(
    upgraded.mechanisms,
    [],
    () => {},
    player.checkpoint(),
    upgraded.lightControls,
    undefined,
    upgraded,
  );
  const water = new WaterBank();
  water.install(upgraded);
  water.bind(upgraded, next);
  water.step(0, new Map<never, never>());
  expect(water.clock(0).azimuth).toBeCloseTo(0.27);
  expect(water.moving).toBe(false);
  expect(water.domain("basin.water")).toBe(0);
  const drive = next.controlForPart("jet4.stream");
  if (!drive) throw Error("No surviving feed");
  next.target(drive, 1);
  next.advance(1);
  water.step(0.016, new Map<never, never>());
  expect(water.clock(0).pressure[0]).toBe(1);
  expect(water.clock(0).pressure[7]).toBe(0);
});

it("keeps a real bore while turning the lip, with neither a flat sleeve nor an end disc", async () => {
  const m = await inspect("basketball-hoop", "ultra", {
    reach: 1,
    gap: 0.1,
    radius: 0.25,
    tube: 0.03,
  });
  const heights = new Set<number>();
  const radii: number[] = [];
  for (const { positions, indices, surfaces } of m.meshes) {
    const range = surfaces?.find((s) => s.part === "rim.ring");
    if (!range) continue;
    for (const index of indices.subarray(range.firstIndex, range.firstIndex + range.indexCount)) {
      const at = (k: number) => positions[3 * index + k] ?? NaN;
      radii.push(Math.hypot(at(0), at(2) - 1.38));
      heights.add(at(1));
    }
  }
  expect(Math.min(...radii)).toBeCloseTo(0.25, 5);
  expect(Math.max(...radii)).toBeCloseTo(0.28, 5);
  expect(heights.size).toBeGreaterThan(4);
});
it("keeps positive winding and leased bounds on a very thick jet over a small basin", async () => {
  const m = await inspect("fountain", "ultra", {
    radius: 0.75,
    stem: 0.13,
    jets: 1,
    stream: 0.033,
    spread: 0.72,
    thickness: 0.22,
    reach: 0.46,
    tiers: 3,
    arc: 1.8,
    rise: 3.2,
    fill: 0.01,
  });
  expect(m.water?.[0]?.spray).toBeDefined();
  expect(m.facts?.["Geometry (budget limit)"]).toBeUndefined();
});
it("steps down a whole dense pergola, never a partial set of supports", async () => {
  const card = registry.builders.get("public-space/pergola");
  if (!card) throw Error("Missing pergola");
  const edits = Object.fromEntries(
    card.fields.map((f) => [
      f.key,
      f.kind === "range"
        ? f.max
        : f.kind === "toggle"
          ? true
          : (card.presets[0]?.values[f.key] ?? ""),
    ]),
  );
  const m = await inspect("pergola", "ultra", edits);
  expect(m.facts?.["Geometry (budget limit)"]).toBe("high");
  expect(signature(m)).toBe(signature(await inspect("pergola", "high", edits)));
  expect(identity(m)).toEqual(identity(await inspect("pergola", "standard", edits)));
});
