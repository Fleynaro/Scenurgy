import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { rotateVector, type GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { station } from "@scenurgy/levels-pack";
import {
  buildTheedPalace,
  planTheedPalace,
  theedPalaceGallery,
  palaceBudget,
  palaceLinks,
  palacePresets,
  upperProcession,
  verifyTheedPalace,
  type PalaceControls,
} from "@scenurgy/star-wars-pack/levels/theed-palace";

type Palace = Awaited<ReturnType<typeof buildTheedPalace>>;
type Source = Pick<GalleryMesh, "positions"> & Partial<Pick<GalleryMesh, "indices">>;
/** @param meshes - Either actual optical draws or an unindexed contact soup.
 * @param at - Probe centre in the assembled building frame. @param dir -
 * Unit vector, tested symmetrically in both directions. @param radius - Half
 * span in metres. @returns A two-sided segment–triangle hit, without relying
 * on a portal flag, authored heading convention or local mesh transform. */
function blocked(meshes: readonly Source[], at: Vec3, dir: Vec3, radius: number) {
  const [x, y, z] = at,
    [dx, dy, dz] = dir;
  for (const { positions: p, indices } of meshes) {
    const count = indices?.length ?? p.length / 3;
    for (let i = 0; i < count; i += 3) {
      const a = 3 * (indices?.[i] ?? i),
        b = 3 * (indices?.[i + 1] ?? i + 1),
        c = 3 * (indices?.[i + 2] ?? i + 2);
      const ax = p[a] ?? NaN,
        ay = p[a + 1] ?? NaN,
        az = p[a + 2] ?? NaN;
      const ux = (p[b] ?? NaN) - ax,
        uy = (p[b + 1] ?? NaN) - ay,
        uz = (p[b + 2] ?? NaN) - az;
      const vx = (p[c] ?? NaN) - ax,
        vy = (p[c + 1] ?? NaN) - ay,
        vz = (p[c + 2] ?? NaN) - az;
      const hx = dy * vz - dz * vy,
        hy = dz * vx - dx * vz,
        hz = dx * vy - dy * vx;
      const determinant = ux * hx + uy * hy + uz * hz;
      if (Math.abs(determinant) < 1e-11) continue;
      const sx = x - ax,
        sy = y - ay,
        sz = z - az;
      const u = (sx * hx + sy * hy + sz * hz) / determinant;
      if (u < -1e-6 || u > 1.000001) continue;
      const qx = sy * uz - sz * uy,
        qy = sz * ux - sx * uz,
        qz = sx * uy - sy * ux;
      const v = (dx * qx + dy * qy + dz * qz) / determinant;
      if (v < -1e-6 || u + v > 1.000001) continue;
      const t = (vx * qx + vy * qy + vz * qz) / determinant;
      if (Math.abs(t) <= radius) return true;
    }
  }
  return false;
}
const point = (at: Vec3, d: Vec3, lateral: number, up: number, ahead = 0): Vec3 => [
  at[0] - d[2] * lateral + d[0] * ahead,
  at[1] + up,
  at[2] + d[0] * lateral + d[2] * ahead,
];
/** @param palace - A fresh build, possibly rotated, mirrored, or tapered.
 * Check both faces of each of the ten transfers. A missing step, glazed
 * panel or residual end wall in the walking lane must fail independently
 * of the symbolic mate checks. Physical contacts are sampled in metre space. */
function inspect(palace: Palace) {
  const contacts = [{ positions: palace.contact }];
  const up: Vec3 = [0, 1, 0];
  for (const { key, socket, closed, error } of palace.joins) {
    expect(error).toBeLessThan(0.0001);
    const { at, yaw, width, height } = socket,
      d: Vec3 = [Math.cos(yaw), 0, Math.sin(yaw)];
    for (const lateral of [-0.43, 0, 0.43]) {
      for (const h of [0.39, 1.68])
        expect(
          blocked(contacts, point(at, d, lateral, h), d, 0.34),
          key + " physical closure",
        ).toBe(closed);
      for (const q of closed ? [-0.06] : [-0.06, 0.06])
        expect(blocked(contacts, point(at, d, lateral, 0, q), up, 0.018), key + " sill floor").toBe(
          true,
        );
    }
    expect(blocked(palace.complete, point(at, d, 0, 1.62), d, 0.35), key + " visible closure").toBe(
      closed,
    );
    if (closed) {
      const seal = palace.complete.filter((m) => m.part.startsWith("cap." + key + "."));
      for (const fraction of [-0.48, -0.2, 0, 0.2, 0.48])
        for (const y of [0.03, 0.5, 0.95]) {
          const probe = point(at, d, fraction * width, y * height);
          expect(blocked(contacts, probe, d, 0.24), "missing solid door").toBe(true);
          expect(blocked(seal, probe, d, 0.24), "missing visible door").toBe(true);
        }
    }
  }
  for (const { run } of palace.plan.runs) {
    const corridor = palace.complete.filter((m) => m.part.startsWith("walk." + run.id + "."));
    // Walk each curved centre line and check that the side panels still span
    // the sweep. Recesses must have actual backing and windows actual panes.
    for (const t of [0.025, 0.216, 0.425, 0.72, 0.94]) {
      const { at, yaw } = station(run, t),
        d: Vec3 = [Math.cos(yaw), 0, Math.sin(yaw)];
      expect(blocked(contacts, at, up, 0.03), run.id + " floor").toBe(true);
      expect(blocked(contacts, point(at, d, 0, 1.57), d, 0.39), run.id + " aisle").toBe(false);
      const w = (run.a.width * (1 - t) + run.b.width * t) / 2;
      for (const sign of [-1, 1]) {
        const side = point(at, d, w * sign, 1.6),
          n: Vec3 = [-d[2], 0, d[0]];
        expect(blocked(contacts, side, n, 0.23), run.id + " side collision").toBe(true);
        expect(blocked(corridor, side, n, 0.23), run.id + " side surface").toBe(true);
      }
    }
  }
  const { pose } = palace.flight.opening,
    normal = rotateVector([0, 0, 1], pose.rotation);
  const gate = palace.complete.filter((m) => m.part === "hangar.hangar.gate");
  const { span, spring } = palace.plan.source.hangar.c;
  for (const x of [-0.45, -0.19, 0, 0.19, 0.45])
    for (const h of [0.35, 1.65, spring * 0.88]) {
      const probe = point(pose.position, normal, x * span, h);
      expect(blocked(contacts, probe, normal, 0.52), "flight shutter collision").toBe(true);
      expect(blocked(gate, probe, normal, 0.52), "flight shutter skin").toBe(true);
    }
}
const hash = (p: Float32Array) => createHash("sha256").update(p).digest("hex");

describe("Theed palace · installed Levels assembly", () => {
  it("recovers missing constraints without reordering authored edges or ignoring a hard conflict", () => {
    const sparse = palaceLinks.map(({ id, from, to }) => ({ id, from, to }));
    const p = planTheedPalace({}, sparse);
    expect(p.trials).toBeGreaterThan(p.runs.length);
    expect(planTheedPalace({}, [...sparse].reverse()).runs).toEqual(p.runs);
    expect(() =>
      planTheedPalace(
        {},
        palaceLinks.map((e) => (e.id === "state" ? { ...e, turn: -90 } : e)),
      ),
    ).toThrow(/overlap/u);
    expect(() => planTheedPalace({}, palaceLinks.slice(1))).toThrow(/Unconnected/u);
    expect(() =>
      planTheedPalace(
        {},
        palaceLinks.map((e) => (e.id === "state" ? { ...e, from: "foyer.return" } : e)),
      ),
    ).toThrow(/occupied/u);
    expect(() =>
      planTheedPalace(
        {},
        palaceLinks.map((e) => (e.id === "state" ? { ...e, to: "throne.glass" } : e)),
      ),
    ).toThrow(/Unknown/u);
    expect(() =>
      planTheedPalace({ routes: '[{"id":"demo","to":"a","from":"b","mispelt":1}]' }),
    ).toThrow(/Invalid/u);
  });
  it("builds the actual palace at three LODs with stable contacts and no optical or physical leaks", async () => {
    const pins = new Set<string>(),
      addresses = new Set<string>();
    let last = Infinity;
    for (const lod of [0, 1, 2] as const) {
      const p = await buildTheedPalace(lod, { cutaway: lod !== 2 });
      const stats = await verifyTheedPalace(p.construction, p.complete, p.plan.c);
      expect(stats.triangles).toBe(p.triangles);
      expect(p.triangles).toBeLessThan(Math.min(last, palaceBudget.maxTriangles));
      last = p.triangles;
      expect(p.bytes).toBeLessThan(palaceBudget.maxBytes);
      expect(p.bytes).toBeGreaterThanOrEqual(stats.bytes);
      expect(p.complete.length).toBeLessThan(palaceBudget.maxDraws);
      expect(p.facts).toMatchObject({
        "Connected rooms": 6,
        Passages: 5,
        "Closed outside exits": 2,
        "Open outside exits": 0,
        Ships: 7,
      });
      expect(p.meshes.length < p.complete.length).toBe(lod !== 2);
      expect(p.joins).toHaveLength(11);
      expect(p.plan.terminals.map((t) => t.key)).toEqual(["federation.return"]);
      expect(p.occurrences).toHaveLength(12);
      expect(p.construction.colliders.length).toBeGreaterThan(p.occurrences.length);
      for (const o of p.occurrences) {
        const digest = hash(o.localContact);
        expect(
          p.construction.colliders.some(
            (k) =>
              k.id.startsWith(o.id + ".") &&
              k.response === "solid" &&
              k.shape.kind === "mesh" &&
              k.shape.digest === digest,
          ),
          o.id + " retained source collider",
        ).toBe(true);
      }
      if (lod < 2) {
        const stone = new Set(
          p.complete
            .filter((m) => m.part.startsWith("walk.") && m.material === "levels:deck")
            .map((m) => m.surfaceMap?.rgba),
        );
        expect(stone.size).toBe(1);
        expect(stone.has(undefined)).toBe(false);
        expect(
          p.complete.some((m) => m.part.startsWith("foyer.") && stone.has(m.surfaceMap?.rgba)),
        ).toBe(true);
      }
      pins.add(hash(p.contact));
      addresses.add(p.joins.map((j) => j.room.id + "/" + j.other.id).join(","));
      inspect(p);
    }
    expect(pins.size).toBe(1);
    expect(addresses.size).toBe(1);
  }, 30000);
  it("fits a reversed, rotated and tapered upper procession that terminates in the core", async () => {
    const input = palacePresets[1]?.values as PalaceControls;
    const p = await buildTheedPalace(1, input, upperProcession);
    expect(p.plan.terminals.map((t) => t.key)).toEqual(["core.entry"]);
    expect(p.plan.runs.some((e) => e.run.a.width !== e.run.b.width)).toBe(true);
    expect(p.plan.runs.find((e) => e.from === "foyer.upper")?.run.b.at[1]).toBe(5.5);
    inspect(p);
  }, 15000);
  it("keeps the inspection editor independent and supports an empty, mirrored hangar", async () => {
    const input = palacePresets[2]?.values as PalaceControls;
    const result = await theedPalaceGallery.build({ ...input, lod: 2, pairs: 0, royal: false });
    expect(result.facts).toMatchObject({ "Connected rooms": 6, "Open outside exits": 0, Ships: 0 });
    expect(result.meshes.some((m) => m.part === "hangar.hangar.roof")).toBe(true);
  }, 15000);
});
