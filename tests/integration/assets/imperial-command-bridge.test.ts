import { expect, it } from "vitest";
import { GallerySurfaceIndex } from "@scenurgy/asset-runtime";
import {
  availableCameraLocations,
  checkedGalleryValues,
  type GalleryMesh,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import imperial from "../../../asset-packs/star-wars/spacecraft/ships/star-destroyer/gallery";
import { buildVenatorReplacementBridge } from "../../../asset-packs/star-wars/levels/venator/replacement-bridge";
import {
  commandBridgePoint,
  commandFasciaZ,
  imperialBridgeServiceLead,
} from "../../../asset-packs/star-wars/spacecraft/ships/star-destroyer/bridge-datum";
import { blocked } from "./triangle-contact-fixture";
import { axisHit, draws, fixture } from "./starship-probes";

const prefix = "imperialBridge.";
const glass = prefix + "bridge.shell.visor.centre.glass";
const viewport =
  /^imperialBridge[.]bridge[.]shell[.]visor[.](?:centre|(?:port|starboard)[1-4])[.]glass$/u;

/** Check the shipped Models route, not a separately drawn set of boxes. */
async function inspect(lod: string, length: number, runningLights = true) {
  return imperial.build(
    checkedGalleryValues(imperial, { ...imperial.presets[0]!.values, lod, length, runningLights }),
  );
}
function indexing(meshes: readonly GalleryMesh[]) {
  const index = new GallerySurfaceIndex();
  for (const mesh of meshes) index.add(mesh);
  return index;
}
const intoShip = [0, 0, -1] as const;
const towardBow = [0, 0, 1] as const;

it.each([
  ["near", 0, 800],
  ["mid", 1, 1600],
  ["far", 2, 2400],
] as const)(
  "fits exactly one real centre viewport without overpainting it at %s",
  async (lod, detail, length) => {
    const model = await inspect(lod, length);
    const scale = length / 1600;
    const full = indexing(model.meshes);
    const room = model.meshes.filter((m) => m.part.startsWith(prefix));
    const host = model.meshes.filter((m) => !m.part.startsWith(prefix));
    const at = (p: Vec3): Vec3 => [scale * p[0], scale * p[1], scale * p[2]];
    const cameras = availableCameraLocations(model).filter((c) => c.id.startsWith("imperial-"));
    expect(model.facts?.["Imperial command bridges"]).toBe(1);
    expect(model.facts?.["MB2 hangars"]).toBe(2);
    expect(room.length).toBeGreaterThan(0);
    expect(new Set(room.map((m) => m.part))).toEqual(new Set([prefix + "bridge"]));
    expect(
      new Set(
        room.flatMap((m) =>
          (m.surfaces ?? []).filter((r) => viewport.test(r.part)).map((r) => r.part),
        ),
      ).size,
    ).toBe(9);
    expect(
      room.every(
        (m) => !m.fractureStatic === m.material.endsWith(".glass") && !("planarReflection" in m),
      ),
    ).toBe(true);
    expect(room.reduce((sum, m) => sum + m.indices.length / 3, 0)).toBeLessThan(
      [42000, 25500, 1800][detail]!,
    );
    const hit = full.pick(at([0, 288.77, -431]), intoShip, 25 * scale);
    expect(hit?.part).toBe(glass);
    const glassZ = -431 - hit!.distance / scale;
    expect(glassZ - commandFasciaZ(0)).toBeGreaterThan(2.4);
    expect(glassZ - commandFasciaZ(0)).toBeLessThan(4.95);
    // A solid frame exists, but no older fake glass or steel through the eye line.
    // The rejected flared faces may not return: above and below the low
    // window casing the first opaque surface is the original facade plane.
    for (const y of [291.9, 293, 284, 282.9]) {
      const wall = full.pick(at([0, y, -431]), intoShip, 32 * scale);
      expect(wall?.part).toBe("bridgeCore");
      expect(-431 - wall!.distance / scale).toBeCloseTo(commandFasciaZ(0), 3);
    }
    for (const x of [-10.4, -7, 7, 10.4])
      expect(full.pick(at([x, 288.76, -431]), intoShip, 30 * scale)?.part).toBe("bridgeCore");
    expect(host.some((mes) => mes.surfaces?.some((r) => r.part === "bridgeWindows"))).toBe(false);
    expect(host.some((mes) => mes.surfaces?.some((r) => r.part === "domePort"))).toBe(true);
    expect(host.some((mes) => mes.surfaces?.some((r) => r.part === "domeStarboard"))).toBe(true);
    expect(cameras.map((c) => c.id)).toEqual([
      "imperial-command-head",
      "imperial-bridge-exterior",
      ...(detail === 2 ? [] : ["imperial-bridge", "imperial-bridge-bow", "imperial-bridge-aft"]),
    ]);
    if (detail === 2) {
      expect(
        room.every((m) =>
          m.surfaces?.every((r) => r.part.startsWith(prefix + "bridge.shell.visor.")),
        ),
      ).toBe(true);
      return;
    }
    // The two service trunks must end behind the physical exterior plane,
    // including the upper exposed radius and the terminal collar. Inspect
    // indexed mounted stock rather than hiding it using an exterior camera.
    const sets = new Set<string>();
    for (const m of room) {
      for (const r of m.surfaces ?? []) {
        if (!r.part.includes(".overhead.services.")) continue;
        sets.add(r.part);
        for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
          const k = 3 * m.indices[i]!;
          const x = m.positions[k]! / scale,
            z = m.positions[k + 2]! / scale;
          expect(z).toBeLessThan(commandFasciaZ(x) - 0.11);
        }
      }
    }
    expect([...sets].filter((p) => p.endsWith(".trunk"))).toHaveLength(2);
    const exterior = indexing(host);
    const bow = cameras.find((c) => c.id === "imperial-bridge-bow");
    if (!bow) throw Error("Missing geometry-owned forward observation pose");
    const dx = bow.target[0] - bow.eye[0],
      dy = bow.target[1] - bow.eye[1],
      dz = bow.target[2] - bow.eye[2];
    const d = Math.hypot(dx, dy, dz);
    const along: Vec3 = [dx / d, dy / d, dz / d];
    expect(full.pick(bow.eye, along, 10 * scale)?.part).toBe(glass);
    const bowDeck = exterior.pick(bow.eye, along, 1350 * scale);
    expect(bowDeck?.part).toMatch(/^(?:hull|portDeck|starboardDeck|portPlates|starboardPlates)$/u);
    expect(bowDeck!.distance).toBeGreaterThan(300 * scale);
    expect(bowDeck!.point[2]).toBeGreaterThan(250 * scale);
    expect(bowDeck!.point[1]).toBeGreaterThan(0);
    for (const [x, y, z] of [
      [0, 1.77, 1.8],
      [-0.24, 1.77, 2.4],
      [0.24, 1.77, 2.4],
    ] as const) {
      const eye = commandBridgePoint([x, y, z], scale);
      expect(full.pick(eye, towardBow, 22 * scale)?.part).toBe(glass);
      expect(exterior.pick(eye, towardBow, 22 * scale)).toBeUndefined();
    }
    // Compare the actual room's familiar floor and seating aisle against both
    // uncut host armor and the complete rendering, not only contact proxies.
    for (const x of [-0.48, 0.21, 0.54])
      for (const y of [0.4, 1.18, 1.67]) {
        const sample = commandBridgePoint([x, y, 2.4], scale);
        expect(blocked(model.meshes, sample, towardBow, 2.82 * scale), [x, y].join()).toBe(false);
      }
    for (const x of [-2.2, 2.2]) {
      const feet = commandBridgePoint([x, -1.68, 2.4], scale);
      expect(blocked(room, feet, [0, 1, 0], 0.035 * scale)).toBe(true);
    }
  },
  30000,
);

it("installs the same authored mesh counts, transforms every coordinate, and retains the native UV and palette streams", async () => {
  const [ship, surveyed, lightsOff] = await Promise.all([
    inspect("near", 1600),
    buildVenatorReplacementBridge(
      { deckReflection: 0 },
      { serviceLeadZ: imperialBridgeServiceLead() },
    ),
    inspect("near", 1600, false),
  ]);
  const mounted = ship.meshes.filter((m) => m.part.startsWith(prefix));
  const dormant = lightsOff.meshes.filter((m) => m.part.startsWith(prefix));
  expect(mounted).toHaveLength(surveyed.meshes.length);
  expect(mounted).toHaveLength(dormant.length);
  for (const [i, actual] of mounted.entries()) {
    const source = surveyed.meshes[i]!,
      dark = dormant[i]!;
    expect(actual.material).toBe(source.material);
    expect(actual.color).toEqual(source.color);
    expect(actual.opacity).toBe(source.opacity);
    expect(actual.surfaceMap?.uv).toEqual(source.surfaceMap?.uv);
    expect(actual.indices).toEqual(source.indices);
    expect(actual.indices).toEqual(dark.indices);
    expect(actual.positions).toEqual(dark.positions);
    expect(dark.emission ?? 0).toBe(0);
    // Reduce the numerical residual once, rather than millions of assertions.
    let error = 0;
    for (let k = 0; k < actual.positions.length; k += 3) {
      const expected = commandBridgePoint([
        source.positions[k]!,
        source.positions[k + 1]!,
        source.positions[k + 2]!,
      ]);
      for (let axis = 0; axis < 3; axis++)
        error = Math.max(error, Math.abs(actual.positions[k + axis]! - expected[axis]!));
    }
    expect(error, actual.material).toBeLessThan(0.00004);
  }
}, 30000);

it("keeps the original terminal caps on the unmounted donor, with no change to the windows or aft service stations", async () => {
  const options = { deckReflection: 0 };
  const full = await buildVenatorReplacementBridge(options);
  const fit = await buildVenatorReplacementBridge(options, {
    serviceLeadZ: imperialBridgeServiceLead(),
  });
  const ends = (mesh: typeof full.meshes) => {
    const z: number[] = [];
    for (const m of mesh)
      for (const r of m.surfaces ?? [])
        if (r.part.endsWith(".trunk"))
          for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++)
            z.push(m.positions[3 * m.indices[i]! + 2]!);
    return [Math.min(...z), Math.max(...z)];
  };
  expect(ends(full.meshes)[0]).toBeCloseTo(-3.5, 5);
  expect(ends(fit.meshes)[0]).toBeCloseTo(imperialBridgeServiceLead(), 5);
  expect(ends(fit.meshes)[1]).toBeCloseTo(ends(full.meshes)[1]!, 5);
  const glass = (m: typeof full.meshes) => m.find((draw) => draw.material.endsWith(".glass"));
  expect(glass(full.meshes)?.positions).toEqual(glass(fit.meshes)?.positions);
  await expect(buildVenatorReplacementBridge(options, { serviceLeadZ: -4 })).rejects.toThrow();
});

it("does not retrofit the historical World provider that still replays the original command block", async () => {
  const historical = await fixture("imperial");
  const recipe = await historical.prepare();
  const draft = draws(recipe, await historical.build(recipe, 0));
  expect(axisHit(draft, 0, 284, 2, 1)?.part).toBe("bridgeWindows");
  expect(draft.some((r) => r.part.startsWith(prefix))).toBe(false);
});
