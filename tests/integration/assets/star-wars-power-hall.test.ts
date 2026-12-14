import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { rotateVector, type GalleryMesh } from "@scenurgy/asset-sdk";
import { assertWalkwayJoin } from "@scenurgy/star-wars-pack/levels/walkway";
import {
  admitHall,
  buildPowerHall,
  hallBudget,
  hallPresets,
  matchHallMouth,
  planPowerHall,
  powerHallGallery,
  verifyPowerHall,
  type HallControls,
} from "@scenurgy/star-wars-pack/levels/theed-power-core";

/** @param a - Raw coordinates and sample in frame order. @returns The
 * coordinate where a ray parallel to the third axis intersects the triangle,
 * using barycentric interpolation in the first two axes. No SDK labels or
 * preset knowledge enter this probe. */
function intersection(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  x: number,
  y: number,
) {
  const det = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (Math.abs(det) < 1e-10) return;
  const u = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / det;
  const v = ((y - ay) * (bx - ax) - (x - ax) * (by - ay)) / det;
  if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) return az + (bz - az) * u + (cz - az) * v;
  return undefined;
}
/** @param contact - XYZ triangle soup. @param x - Lateral sample.
 * @param v - Y for a horizontal ray, Z for a vertical ray.
 * @param vertical - Return all floor heights instead of axial Z hits. */
function cast(contact: Float32Array, x: number, v: number, vertical: boolean) {
  const results: number[] = [],
    b = vertical ? 2 : 1,
    c = 3 - b;
  for (let i = 0; i < contact.length; i += 9) {
    const value = (d: number) => contact[i + d] ?? NaN;
    const hit = intersection(
      value(0),
      value(b),
      value(c),
      value(3),
      value(3 + b),
      value(3 + c),
      value(6),
      value(6 + b),
      value(6 + c),
      x,
      v,
    );
    if (hit !== undefined) results.push(hit);
  }
  return results;
}
/** @param draws - Visible indexed faces only. @param y - Height above deck.
 * @param z - Probe inside the initial light cylinder. @returns The actual
 * primitive ownership ranges struck by a lateral ray, ordered from +X. */
function sights(draws: readonly GalleryMesh[], y: number, z: number) {
  const hits: { x: number; part: string; slot: string }[] = [];
  for (const m of draws)
    for (const range of m.surfaces ?? []) {
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
        const at = (v: number, axis: number) =>
          m.positions[(m.indices[i + v] ?? NaN) * 3 + axis] ?? NaN;
        const x = intersection(
          at(0, 1),
          at(0, 2),
          at(0, 0),
          at(1, 1),
          at(1, 2),
          at(1, 0),
          at(2, 1),
          at(2, 2),
          at(2, 0),
          y,
          z,
        );
        if (x !== undefined) hits.push({ x, part: range.part, slot: range.slot });
      }
    }
  return hits.sort((a, b) => b.x - a.x);
}
const digest = (array: Float32Array) => createHash("sha256").update(array).digest("hex");
const lods = [0, 1, 2] as const;
describe("Theed Palace Power Core", () => {
  it("checks actual resident winding, optics, budgets and LOD-invariant physical joins", async () => {
    const contacts = new Set<string>(),
      addresses = new Set<string>();
    let previousTriangles = Infinity,
      previousBytes = Infinity;
    for (const lod of lods) {
      const h = await buildPowerHall(lod);
      const stats = await verifyPowerHall(h.construction, h.complete, lod, h.plan.c);
      expect(stats.triangles).toBeLessThan(Math.min(previousTriangles, hallBudget.maxTriangles));
      expect(stats.bytes).toBeLessThan(Math.min(previousBytes, hallBudget.maxBytes));
      previousTriangles = stats.triangles;
      previousBytes = stats.bytes;
      const hash = digest(h.contact);
      expect(h.construction.colliders[0]).toMatchObject({ shape: { kind: "mesh", digest: hash } });
      contacts.add(hash);
      addresses.add(JSON.stringify([h.construction.attachments, h.construction.supports]));
      const map = new Map<string, string>(h.construction.slots.map((s) => [s.id, s.part]));
      const mismatch = h.complete.some(
        (m) => !m.surfaces?.length || m.surfaces.some((r) => map.get(r.slot) !== r.part),
      );
      expect(mismatch).toBe(false);
      expect(h.deckJoins).toHaveLength(2 * h.plan.axes.length * h.plan.tiers.length);
      for (const { link, ring } of h.deckJoins) assertWalkwayJoin(link, ring);
      expect(h.bridgePorts).toHaveLength(2);
      for (const [i, b] of h.bridgePorts.entries()) {
        const landing = h.landings[i];
        if (!landing) throw Error("Unconnected bridge");
        assertWalkwayJoin(b, landing);
      }
    }
    expect(contacts.size).toBe(1);
    expect(addresses.size).toBe(1);
  }, 20000);

  it("admits a held-out mixed profile and leaves both real doorways and the full path usable", async () => {
    const h = await buildPowerHall(1, {
      radius: 22.25,
      height: 13,
      depth: 32,
      portalWidth: 3.9,
      portalHeight: 3.2,
      bridgeWidth: 1.95,
      departure: true,
      endProfile: "arch",
      outerWidth: 3.1,
      bend: -17,
      seed: 4096,
      shaftCount: 6,
      lowerTiers: 3,
      upperTiers: 2,
      spacing: 4.1,
      ringWidth: 1.25,
      beamRadius: 0.6,
    });
    expect(h.ports).toHaveLength(2);
    const r = h.plan.c.radius;
    for (const x of [-0.86, 0, 0.77]) {
      for (const y of [0.06, 1.45, 2.12]) {
        const hit = cast(h.contact, x, y, false).some((z) => Math.abs(z) < r + 0.3);
        expect(hit).toBe(false);
      }
      for (const z of [
        -r - 0.03,
        -r + 0.03,
        -r + 3.14,
        -r + 3.17,
        0,
        r - 1.82,
        r - 1.78,
        r - 0.03,
        r + 0.03,
      ])
        expect(cast(h.contact, x, z, true).some((y) => Math.abs(y) < 1e-4)).toBe(true);
    }
    for (const { socket, run, port } of h.plan.spans) {
      expect(matchHallMouth(socket, run)).toBe(0);
      expect(() => matchHallMouth({ ...socket, profile: "round" }, run)).toThrow();
      expect(() => matchHallMouth({ ...socket, yaw: socket.yaw + 0.01 }, run)).toThrow();
      expect(port.contract).toBe("levels:Passage");
      expect(port.pose.position).toEqual(socket.at);
      expect(rotateVector([1, 0, 0], port.pose.rotation)[2]).toBeCloseTo(
        Math.sign(socket.at[2]),
        8,
      );
    }
  });

  it("keeps optical effects transmissive and outside the contact soup, with real annular bores", async () => {
    const lit = await buildPowerHall(0, { approach: false, consoles: false });
    const dark = await buildPowerHall(2, {
      approach: false,
      consoles: false,
      beams: false,
      cutaway: true,
    });
    expect(digest(lit.contact)).toBe(digest(dark.contact));
    const axis = lit.plan.axes[0];
    if (!axis) throw Error("Missing lens axis");
    const ray = sights(lit.complete, 1.313, axis.z + 0.04);
    const lamp = ray.find((r) => r.part === "hall.axis.0.shaft");
    expect(lamp?.x).toBeCloseTo(axis.x + lit.plan.c.beamRadius, 2);
    const material = lit.construction.slots.find((s) => s.id === lamp?.slot);
    expect(material?.optical).toMatchObject({
      kind: "transmissive",
      transmittance: 1 - lit.plan.c.opacity,
    });
    expect(sights(dark.complete, 1.313, axis.z + 0.04).some((r) => r.part.endsWith(".shaft"))).toBe(
      false,
    );
    for (const a of lit.plan.axes) {
      const through = cast(lit.contact, a.x, a.z, true);
      expect(
        through.every(
          (y) => Math.abs(y + lit.plan.c.depth) < 1e-4 || Math.abs(y - lit.plan.c.height) < 1e-4,
        ),
      ).toBe(true);
      const annulus = cast(lit.contact, a.x + lit.plan.c.ringRadius, a.z, true);
      for (const tier of lit.plan.tiers)
        expect(annulus.some((y) => Math.abs(y - tier.y) < 1e-4)).toBe(true);
    }
  });

  it("leaves two reusable, correctly oriented deck targets when desks are removed", async () => {
    const full = await buildPowerHall(1, { deskOffset: 0.38, deskAngle: 24, approach: false });
    const bare = await buildPowerHall(2, {
      deskOffset: 0.38,
      deskAngle: 24,
      approach: false,
      desks: false,
    });
    expect(bare.consoleMounts).toEqual(full.consoleMounts);
    expect(full.consoleMounts).toHaveLength(2);
    expect(full.bearings.length).toBeGreaterThanOrEqual(4);
    expect(full.bearings.reduce((n, p) => n + p.loadNewtons, 0)).toBeCloseTo(2 * 60 * 9.81, 6);
    for (const p of [...full.consoleMounts, ...full.bearings]) {
      const [x, y, z] = p.pose.position;
      expect(p.contract).toBe("star-wars:console.deckMount");
      expect(cast(bare.contact, x, z, true).some((v) => Math.abs(v - y) < 1e-5)).toBe(true);
    }
    expect(bare.bearings).toHaveLength(0);
    expect(bare.construction.parts.some((p) => p.id.includes(".desk."))).toBe(false);
    const stripped = await buildPowerHall(2, { approach: false, consoles: false });
    expect(stripped.consoleMounts).toHaveLength(0);
  });

  it.each(hallPresets)(
    "builds all three representations of $name through public editor channels",
    async (preset) => {
      expect(admitHall(preset.values as HallControls)).toEqual(preset.values);
      let triangles = Infinity;
      for (const lod of lods) {
        const model = await powerHallGallery.build({ ...preset.values, lod });
        const actual = model.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
        expect(actual).toBeGreaterThan(0);
        expect(actual).toBeLessThan(triangles);
        triangles = actual;
      }
    },
    15000,
  );

  it("rejects impossible channels before tessellation", () => {
    for (const changes of [
      { shaftCount: 7 },
      { shaftCount: 12, radius: 21, orbit: 0.5, ringRadius: 3.2 },
      { beamRadius: 1.2, ringRadius: 1.6 },
      { lowerTiers: 4, depth: 18, spacing: 5 },
      { portalHeight: NaN },
      { linkWidth: 2.2, ringRadius: 1.6, ringWidth: 1.3 },
    ])
      expect(() => planPowerHall(changes)).toThrow();
  });
});
