import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import type { GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";
import { axisHit, draws, fixture } from "./starship-probes";

// Rooms have independent measured budgets and must not spend any of the legacy
// exterior allowance. Exterior regressions still inspect the assembled ship optically.
const installedRoom = (part: string) =>
  part.startsWith("imperialBridge.") || part.startsWith("mb2Hangar.");

/** @param change - Edits to the actual first preset, not a test drawing.
 * @returns A real Models build and its indexed hit ranges. */
async function inspect(change: GalleryValues = {}) {
  const ship = cards.find((card) => card.id === "star-destroyer");
  const fleet = ship?.presets[0];
  if (!ship || !fleet) throw Error("Missing Imperial fleet");
  const model = await ship.build(checkedGalleryValues(ship, { ...fleet.values, ...change }));
  const surfaces = model.meshes.flatMap((mesh) => {
    // Single-slot batches use the outer part field. Merged batches require
    // the original range: their outer part may be a shared ancestor.
    const ranges = mesh.surfaces ?? [
      { part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length },
    ];
    return ranges.map((range) => ({ part: range.part, appearance: mesh.material, mesh, range }));
  });
  return { model, surfaces };
}

/** @param model - Actual projection.
 * @returns Buffer and range fingerprint without material substitutions. */
function geometry(model: GalleryModel) {
  const hash = createHash("sha256");
  for (const m of model.meshes) {
    hash
      .update(m.positions)
      .update(m.indices)
      .update(JSON.stringify([m.part, m.surfaces]));
    if (m.normals) hash.update(m.normals);
  }
  return hash.digest("hex");
}

it("keeps the refitted shoulder, three recessed flank lights and open keel optically distinct from the retained ship", async () => {
  const legacy = await fixture("imperial");
  const archive = await legacy.prepare();
  for (const [level, lod] of ["near", "mid", "far"].entries()) {
    const { model, surfaces } = await inspect({ lod });
    const old = draws(archive, await legacy.build(archive, level));
    // New flat forward corners flank the old rounded nose. The archived
    // worker must still return the exposed sloping armour at this location.
    for (const side of [-1, 1] as const) {
      expect(axisHit(old, side * 60, 18, 1, 1)?.part).not.toBe("terraceBase");
      expect(axisHit(surfaces, side * 60, 18, 1, 1)?.part).toBe("terraceBase");
      expect(axisHit(surfaces, side * 60, -133, 1, 1)?.part).toBe("terraceMiddle");
      expect(axisHit(surfaces, side * 60, -253, 1, 1)?.part).toBe("terraceCrown");
      for (const z of [-575, -138.5, 366.5]) {
        const lens = axisHit(surfaces, 0, z, 0, side);
        const lip = axisHit(surfaces, 11.8, z, 0, side);
        expect(lens?.part).toBe(side === 1 ? "starboardWindows" : "portWindows");
        expect(lip?.part).toBe(side === 1 ? "starboardRail" : "portRail");
        expect(Math.abs(lip?.height ?? 0) - Math.abs(lens?.height ?? Infinity)).toBeGreaterThan(2);
      }
    }
    // The pinned drawing still has the old slit; the resident refit looks
    // through the actual Centre visor of its mounted surveyed command room.
    expect(axisHit(old, 0, 284, 2, 1)?.part).toBe("bridgeWindows");
    expect(axisHit(surfaces, 0, 288.76, 2, 1)?.part).toBe(
      "imperialBridge.bridge.shell.visor.centre.glass",
    );
    expect(axisHit(surfaces, 0, 318, 2, 1)).toBeUndefined();
    expect(axisHit(surfaces, 3, 90, 1, -1)?.part).toBe("bayRoof");
    expect(new Set(surfaces.filter((s) => !installedRoom(s.part)).map((s) => s.part))).toEqual(
      new Set(archive.construction.parts.filter((p) => p.id !== "bridgeWindows").map((p) => p.id)),
    );
    expect(model.facts).toMatchObject({
      Provider: "star-wars:imperialCruiser",
      LOD: level,
      Parts: 62,
    });
  }
}, 20000);

it("varies scale, trim and both optical circuits without changing the powered ship's geometry", async () => {
  const edited = { length: 1131, seed: 9101, panelDensity: 73, hangarOpen: 31 };
  const { model } = await inspect(edited);
  const unlit = await inspect({ ...edited, runningLights: false, engineGlow: false });
  const light = model.meshes.find((m) => m.material === "star-wars:imperial-window");
  if (!light) throw Error("Missing warm portlight glazing");
  expect(light.color[0]).toBeGreaterThan(light.color[2]);
  expect(light.emission).toBeGreaterThan(0);
  expect(unlit.model.meshes.every((m) => !m.emission && !m.unlit)).toBe(true);
  expect(geometry(unlit.model)).toBe(geometry(model));
  expect(geometry((await inspect(edited)).model)).toBe(geometry(model));
  expect(geometry((await inspect({ ...edited, seed: 4428 })).model)).not.toBe(geometry(model));
});

it("checks the emitted refit across LOD, density, door and dimensional limits", async () => {
  for (const [length, seed, panelDensity, hangarOpen] of [
    [800, 1, 0, 0],
    [2400, 99999, 100, 100],
    [1599, 22521, 100, 63],
    [1801, 30013, 34, 49],
  ] as const) {
    let lastTriangles = Infinity;
    for (const [lod, limit] of [
      ["near", 50000],
      ["mid", 23000],
      ["far", 8500],
    ] as const) {
      const { model, surfaces } = await inspect({ length, seed, panelDensity, hangarOpen, lod });
      const count = surfaces
        .filter((s) => !installedRoom(s.part))
        .reduce((sum, s) => sum + s.range.indexCount / 3, 0);
      expect(count).toBeLessThanOrEqual(limit);
      expect(count).toBeLessThan(lastTriangles);
      lastTriangles = count;
      expect(model.meshes.filter((m) => !installedRoom(m.part)).length).toBeLessThanOrEqual(42);
      const scale = length / 1600;
      expect(axisHit(surfaces, 3 * scale, 90 * scale, 1, -1)?.part).toBe(
        hangarOpen === 0 ? "starboardDoor" : "bayRoof",
      );
      expect(axisHit(surfaces, 111 * scale, -510 * scale, 1, 1)?.height).toBeCloseTo(
        340.5 * scale,
        2,
      );
    }
  }
}, 30000);
