import { expect, it } from "vitest";
import type { AssetConstruction, GalleryMesh } from "@scenurgy/asset-sdk";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { canonicalHash, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import { buildVenatorInspection } from "@scenurgy/star-wars-pack/levels/venator/installation";
import {
  linkVenatorRefit,
  refitSymbols,
  venatorRefitDesign,
  venatorRefitProvider,
} from "@scenurgy/star-wars-pack/spacecraft/venator-refit";
import { fixture, witness } from "./starship-probes";
import { blocked } from "./triangle-contact-fixture";

// Held-out survey references for the chosen waist, in 1,000 m hull coordinates.
// Do not derive probe locations from a mounted mesh or the fit under test.
const centreY = 10.93312101910828;
const centreZ = -119;
const sides = [-1, 1] as const;
const fixtures = [
  ["near", 1000, 100],
  ["mid", 1137, 104],
  ["far", 850, 90],
] as const;
const bayName = (side: -1 | 1) => (side < 0 ? "portAftbay" : "aftbay");
const controlId = (side: -1 | 1) => (side < 0 ? "portHangarDoors" : "starboardHangarDoors");
const hasPart = (m: GalleryMesh, id: string) =>
  m.surfaces?.some(({ part }) => part === id) || m.part === id;

it.each(fixtures)(
  "supplies two independent full-depth bays with open flight paths and separate membrane stock at %s",
  async (lod, length, beam) => {
    const ship = await buildVenatorInspection({ lod, length, beam, destructible: true });
    const k = length / 1000,
      b = (k * beam) / 100;
    const xyz = (x: number, y: number, z: number): Vec3 => [x * b, y * k, z * k];
    const solid = ship.meshes.filter((m) => !m.nonSolid && !m.background);
    const fracture = ship.fracture;
    expect(fracture).toBeDefined();
    for (const sign of sides) {
      const prefix = bayName(sign);
      const bay = ship.meshes.filter((m) => m.part.startsWith(prefix + "."));
      const membrane = bay.filter((m) => hasPart(m, prefix + ".gate.field"));
      expect(membrane).toHaveLength(1);
      expect(membrane[0]).toMatchObject({ nonSolid: true });
      expect(membrane[0]?.opacity).toBeLessThan(0.1);
      expect(fracture?.components.some(({ part }) => part === prefix + ".gate.field")).toBe(false);
      // Start inside the occupied deck and carry the rays past the hull.
      // A refit's former shallow apron at |X|=93 cannot survive this gate.
      for (const u of [-12.83, 0.41, 12.51])
        for (const v of [-4.6, 0.57, 4.12]) {
          const point = xyz(sign * 100, centreY + v, centreZ + u);
          expect(blocked(solid, point, [1, 0, 0], 24 * b)).toBe(false);
          expect(blocked(membrane, point, [1, 0, 0], 24 * b)).toBe(true);
        }
      // The void must have a real floor and back wall, not just missing skin.
      expect(blocked(bay, xyz(sign * 72, centreY - 9, centreZ), [0, 1, 0], 0.2 * k)).toBe(true);
      expect(blocked(bay, xyz(sign * 41.3, centreY, centreZ + 10.8), [1, 0, 0], 1.3 * b)).toBe(
        true,
      );
      expect(blocked(solid, xyz(sign * 116, centreY, centreZ + 32), [1, 0, 0], 4 * b)).toBe(true);
      const camera = ship.cameraLocations?.find(({ id }) => id === prefix);
      expect(camera).toBeDefined();
      if (!camera) throw Error("Missing mounted side view: " + prefix);
      expect(sign * (camera.target[0] - camera.eye[0])).toBeGreaterThan(0);
      expect(
        fracture?.section?.clearances?.some(({ min, max }) => {
          const [x, y, z] = xyz(sign * 80, centreY, centreZ);
          return x > min[0] && x < max[0] && y > min[1] && y < max[1] && z > min[2] && z < max[2];
        }),
      ).toBe(true);
    }

    // Vertex-by-vertex: relative to the pair of floor origins, a 180° yaw
    // negates ship X/Z but preserves Y and winding. A reflected copy would
    // get the stock behind the gate right but reverse text and normals.
    const starboard = ship.meshes.filter((m) => m.part.startsWith("aftbay."));
    const port = ship.meshes.filter((m) => m.part.startsWith("portAftbay."));
    expect(port.length).toBe(starboard.length);
    for (const [index, right] of starboard.entries()) {
      // A single owner can appear in separate material batches. Both
      // installs preserve the same source batch order, not a unique mesh ID.
      const left = port[index];
      if (!left?.normals || !right.normals) throw Error("Port occurrence missing " + right.part);
      expect(left.part).toBe(right.part.replace("aftbay.", "portAftbay."));
      expect(left.indices === right.indices).toBe(true);
      expect(left.material).toBe(right.material);
      let maxError = 0;
      for (let j = 0; j < right.positions.length; ++j) {
        const expected =
          j % 3 === 0
            ? -Number(right.positions[j])
            : j % 3 === 1
              ? Number(right.positions[j])
              : 2 * centreZ * k - Number(right.positions[j]);
        const expectedNormal = Number(right.normals[j]) * (j % 3 === 1 ? 1 : -1);
        maxError = Math.max(
          maxError,
          Math.abs(Number(left.positions[j]) - expected),
          Math.abs(Number(left.normals[j]) - expectedNormal),
        );
      }
      expect(maxError).toBeLessThan(0.00005);
    }
  },
  30_000,
);

it.each(fixtures)(
  "keeps both real diamond shutters independent of one another, the field and the dorsal mechanism at %s",
  async (lod, length, beam) => {
    const ship = await buildVenatorInspection({
      lod,
      length,
      beam,
      destructible: true,
      bayOpening: 37,
    });
    const owners = new Set(ship.meshes.flatMap((m) => m.surfaces?.map((r) => r.part) ?? [m.part]));
    validateMechanismManifest(ship.mechanisms, owners);
    const drive = createMechanismState(ship.mechanisms);
    const port = { id: controlId(-1) },
      starboard = { id: controlId(1) };
    const k = length / 1000,
      b = (k * beam) / 100;
    const point = (side: -1 | 1, u: number, v: number): Vec3 => [
      side * 115 * b,
      (centreY + v) * k,
      (centreZ + u) * k,
    ];
    const parts = (side: -1 | 1) =>
      ship.meshes.filter((m) => m.part.startsWith(side < 0 ? "portSideGate" : "sideGate"));
    const leafStock = (side: -1 | 1, ticks: number) => {
      const poses = new Map(drive.poses(ticks).map((pose) => [pose.part, pose]));
      return parts(side).map((m) => {
        const pose = poses.get(m.part);
        if (!pose) throw Error("Missing side door motion " + m.part);
        expect(pose.translation.slice(0, 2)).toEqual([0, 0]);
        return {
          indices: m.indices,
          positions: m.positions.map((v, j) => v + (j % 3 === 2 ? pose.translation[2] : 0)),
        };
      });
    };
    for (const side of sides) {
      const leaves = parts(side);
      expect(leaves).toHaveLength(4);
      for (const leaf of leaves) {
        expect(leaf.nonSolid).not.toBe(true);
        expect(leaf.opacity ?? 1).toBe(1);
        const support = ship.fracture?.components.find((c) => c.part === leaf.part)?.supports;
        expect(support).toEqual([side < 0 ? "portWing" : "starboardWing"]);
      }
      expect(drive.poses(0).some(({ part }) => part === bayName(side) + ".gate.field")).toBe(false);
    }
    const hit = (side: -1 | 1, tick: number, u: number, v: number) =>
      blocked(leafStock(side, tick), point(side, u, v), [1, 0, 0], 4 * b);
    expect(hit(-1, 0, 0.12, -0.15)).toBe(false);
    expect(hit(1, 0, 0.12, -0.15)).toBe(false);

    drive.setTarget(port, 0, 0);
    expect(drive.read(port, 60).current).toBeGreaterThan(0);
    expect(drive.read(port, 60).current).toBeLessThan(1);
    expect(drive.read(starboard, 60).current).toBe(1);
    for (const u of [-21, -13, -4, 0.12, 3, 14, 21])
      for (const v of [-6, -2, 0.1, 3, 6]) expect(hit(-1, 150, u, v)).toBe(true);
    expect(hit(1, 150, 0.12, -0.15)).toBe(false);

    drive.setTarget(port, 0.25, 150);
    drive.setTarget(starboard, 0, 150);
    expect(hit(-1, 300, 0.1, 0.1)).toBe(false);
    expect(hit(-1, 300, 6, 0.2)).toBe(false);
    expect(hit(-1, 300, 0.2, 6)).toBe(false);
    for (const u of sides) for (const v of sides) expect(hit(-1, 300, u * 6, v * 5)).toBe(true);
    expect(hit(1, 300, 0.12, -0.15)).toBe(true);
    drive.setTarget(port, 1, 300);
    expect(drive.read({ id: "mainHangarDoors" }, 450).current).toBe(0.37);
    expect(hit(-1, 450, -0.98, 2)).toBe(false);
    expect(hit(1, 450, -0.98, 2)).toBe(true);
  },
  30_000,
);

it("cuts bilateral hull contact voids only for actual reservations, keeping independent ports and intact central stock", async () => {
  const boxAt = (c: AssetConstruction, point: Vec3) =>
    c.colliders.some((part) => {
      if (part.response !== "solid" || part.shape.kind !== "box") return false;
      const { size } = part.shape;
      const { position } = part.pose;
      return point.every((x, i) => Math.abs(x - Number(position[i])) * 2 < Number(size[i]));
    });
  const { input, control } = await fixture("venator");
  const operation = linkVenatorRefit({
    namespace: "star-wars",
    version: "1.17.0",
    digest: await canonicalHash([venatorRefitProvider, venatorRefitDesign, refitSymbols]),
  }).open();
  const prepare = async (params: Readonly<Record<string, boolean>>) =>
    witness(
      await operation.prepare(
        {
          ...input,
          params: { length: 1000, ...params },
          seed: parseWorldSeed(1729),
        },
        control,
      ),
    ).construction;
  const [bare, starboard, fitted] = await Promise.all([
    prepare({}),
    prepare({ reserveSideHangar: true }),
    prepare({ reserveSideHangar: true, reservePortHangar: true }),
  ]);
  expect(boxAt(bare, [-78, centreY, -119.4])).toBe(true);
  expect(boxAt(starboard, [-78, centreY, -119.4])).toBe(true);
  expect(boxAt(starboard, [78, centreY, -119.4])).toBe(false);
  for (const sign of sides) {
    for (const z of [-143.5, -127.3, -114.12, -98.4])
      for (const x of [42.5, 65.2, 78, 93.3, 116.9])
        expect(boxAt(fitted, [sign * x, centreY, z])).toBe(false);
    expect(boxAt(fitted, [sign * 93.3, centreY - 10, -119.4])).toBe(true);
    expect(boxAt(fitted, [sign * 93.3, centreY + 10, -119.4])).toBe(true);
    expect(boxAt(fitted, [sign * 93.3, centreY, -155])).toBe(true);
  }
  expect(boxAt(fitted, [37.5, centreY, -119.4])).toBe(true);
  const a = fitted.attachments.find(({ id }) => id === "aftMount");
  const p = fitted.attachments.find(({ id }) => id === "portAftMount");
  expect(a?.part).toBe("waistFrame");
  expect(p?.part).toBe("portWaistFrame");
  expect(a?.pose.position[0]).toBe(78);
  expect(p?.pose.position[0]).toBe(-78);
  for (const socket of [a, p]) {
    expect(socket?.pose.position[1]).toBeCloseTo(centreY - 9, 10);
    expect(socket?.pose.position[2]).toBe(centreZ);
  }
  expect(a?.pose.rotation[1]).toBe(Math.SQRT1_2);
  expect(p?.pose.rotation[1]).toBe(-Math.SQRT1_2);
});
