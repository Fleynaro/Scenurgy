import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { measure } from "../../../apps/client/gallery/catalog";
import { admittedStage } from "../../../apps/client/gallery/rendering/quality";
import {
  buildCoruscant,
  cityDefault,
  surveyDistrict,
  coruscantGallery,
} from "@scenurgy/star-wars-pack/city";
import {
  buildCityBuilding,
  buildSkyline,
  cityBuildingGallery,
  arcologies,
  wiring,
  type Section,
} from "@scenurgy/star-wars-pack/city/buildings";
import { buildCityTerrain } from "@scenurgy/star-wars-pack/city/terrain";

/** Compare actual indexed geometry and UVs rather than names, preset IDs,
 * counts or summary metadata. Optical stock power may change on the same wall.
 * @param draws - Admitted output in district metres. */
function silhouette(draws: readonly GalleryMesh[]) {
  const sha = createHash("sha256");
  for (const m of draws) {
    sha.update(m.part).update(m.positions).update(m.indices);
    if (m.normals) sha.update(m.normals);
    if (m.surfaceMap) sha.update(m.surfaceMap.uv).update(m.surfaceMap.rgba);
    sha.update(JSON.stringify(m.surfaces));
  }
  return sha.digest("hex");
}
/** @param meshes - Real pin table for the outgoing batches.
 * @returns Number of individually addressable cladding ranges. */
function owners(meshes: readonly GalleryMesh[]) {
  let n = 0;
  for (const m of meshes) {
    let cursor = 0;
    for (const run of m.surfaces ?? []) {
      if (
        run.firstIndex !== cursor ||
        run.indexCount < 3 ||
        run.indexCount % 3 ||
        !run.slot.startsWith(run.part + ".")
      )
        throw Error("Invalid cladding ownership at " + m.part);
      cursor += run.indexCount;
      n++;
    }
    if (cursor !== m.indices.length) throw Error("Missing surface " + m.part);
  }
  return n;
}
describe("Coruscant building workshop", () => {
  it("projects every preset with diminishing measured complexity and exact range ownership", async () => {
    for (const { values } of cityBuildingGallery.presets) {
      let previous = Infinity;
      for (const lod of [0, 1, 2]) {
        const result = await cityBuildingGallery.build({ ...values, lod });
        const { triangles, bytes } = measure(result);
        expect(triangles).toBeLessThan(previous);
        expect(bytes).toBeLessThan(5 * 1024 ** 2);
        expect(owners(result.meshes)).toBeGreaterThan(8);
        previous = triangles;
      }
    }
  }, 20000);
  it("combines unseen extreme geometry, rejects duplicate IDs, and leaves RGB untouched under load", () => {
    const profile: Section = {
      ...arcologies.ledge,
      width: 45,
      height: 1750,
      depth: 86,
      jog: -87,
      lip: 55,
      fins: 9,
      arch: 100,
      posts: 11,
      mast: 30,
      tiers: 8,
      needles: 7,
      ribs: 16,
    };
    const first = buildCityBuilding(profile, wiring, 0.537, 0);
    const second = buildCityBuilding(profile, wiring, 0.91, 0);
    expect(measure({ meshes: first }).size[1]).toBeCloseTo(profile.height, 4);
    expect(silhouette(first)).toEqual(silhouette(second));
    expect(first.length).toBeLessThanOrEqual(11);
    const a = { profile, id: "exchange", x: 340, y: 80, z: -85, yaw: -19, detail: 1 } as const;
    expect(() => buildSkyline([a, a], wiring, 0, 1)).toThrow(/mount/u);
    expect(() => buildCityBuilding({ ...profile, tiers: 16 })).toThrow();
    expect(() => buildCityBuilding({ ...profile, width: NaN })).toThrow();
  });
  it("zero occupancy switches off openings, without darkening substrate or losing any part", () => {
    const extract = (occupancy: number) =>
      buildCityBuilding(arcologies.arcade, { ...wiring, occupancy }, 1).find(
        (m) => m.surfaceMap?.emissionMask,
      )?.surfaceMap?.rgba;
    const a = extract(0),
      b = extract(100);
    if (!a || !b) throw Error("No addressable apertures");
    expect(a.every((channel, i) => (i % 4 === 3 ? channel === 0 : channel === b[i]))).toBe(true);
    expect(b.some((channel, i) => i % 4 === 3 && channel > 0)).toBe(true);
  });
});
describe("static city composition", () => {
  it("reserves the landmark precincts and preserves principal sight lines at maximum ordinary rise", () => {
    const { mounts, pads, clearances } = surveyDistrict(125);
    expect(clearances.map((d) => d.radius)).toEqual([1450, 880, 1510]);
    const maxima = clearances.map((d) => Math.floor(d.nearest));
    const index = new Map(pads.map((p) => [p.id, p]));
    const envelope = mounts
      .filter((m) => !m.profile.lip)
      .map((m) => {
        const p = index.get(m.id);
        if (!p) throw Error(m.id);
        return {
          x: p.x,
          z: p.z,
          rx: p.width * 0.5,
          rz: p.depth * 0.5,
          top: m.y + m.profile.height,
        };
      });
    // Independent nearest point on a rotated building's reserved AABB.
    // Verify the reported clearance at the maximum height, not just a
    // distant centre point hiding a projecting eave in the buffer.
    for (const [j, d] of clearances.entries()) {
      const site = index.get(d.id);
      if (!site) throw Error(d.id);
      const distances = envelope
        .filter((o) => o.top > 150)
        .map((o) => {
          const x = Math.max(o.x - o.rx, Math.min(site.x, o.x + o.rx));
          const z = Math.max(o.z - o.rz, Math.min(site.z, o.z + o.rz));
          return Math.hypot(x - site.x, z - site.z);
        });
      const nearest = Math.min(...distances);
      expect(nearest).toBeGreaterThanOrEqual(d.radius);
      expect(Math.floor(nearest)).toBe(maxima[j]);
    }
    const scene = buildCoruscant({ ...cityDefault, rise: 125, lod: 2 });
    const camera = scene.stage?.camera;
    if (!camera) throw Error("missing principal view");
    const [ex, ey, ez] = camera;
    // Both overhangs, their centres, and the Temple spires and entry.
    // Test the full segment by intersecting its x/z intervals and taking
    // the lowest sightline elevation on the resulting interval.
    for (const [x, y, z] of [
      [215, 295, 1180],
      [-285, 317, 1180],
      [715, 317, 1180],
      [215, 65, 868],
      [-226, 90, -390],
      [-494, 70, -390],
      [44, 70, -390],
      [-1510, 390, 1340],
      [-1510, 68, 920],
      [-1820, 290, 1340],
      [-1200, 290, 1340],
    ] as const) {
      const blocked = envelope.filter((o) => {
        const t0 = (o.x - o.rx - ex) / (x - ex),
          t1 = (o.x + o.rx - ex) / (x - ex);
        const lo = Math.max(0, Math.min(t0, t1), (o.z - o.rz - ez) / (z - ez));
        const hi = Math.min(1, Math.max(t0, t1), (o.z + o.rz - ez) / (z - ez));
        return lo <= hi && o.top >= ey + (y - ey) * hi;
      });
      expect(blocked).toEqual([]);
    }
    const ids = scene.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? []);
    expect(ids).toContain("crossing.temple.deck");
    expect(ids).toContain("crossing.forum.deck");
  });
  it("keeps arches, clamps, ribs and undercroft as independent bounded workshop controls", () => {
    for (const jog of [-90, 0, 90]) {
      const profile: Section = {
        ...arcologies.arcade,
        jog,
        waist: 33,
        lip: 62,
        boss: 80,
        channels: 5,
        apronBay: 88,
        postHeight: 64,
        posts: 8,
        knuckle: 89,
        pilasters: 12,
        rails: 3,
        stairs: 18,
        clips: 34,
        lanternRise: 11,
      };
      const detail = buildCityBuilding(profile);
      const addresses = detail.flatMap((m) => m.surfaces?.map((s) => s.part) ?? []);
      for (const segment of [".bezel", ".brace.", ".clamp.", ".channel.", ".portal"])
        expect(addresses.some((id) => id.includes(segment))).toBe(true);
      for (const m of detail) {
        const valid = m.positions.every(
          (n, i) =>
            Number.isFinite(n) &&
            (i % 3 === 1
              ? n >= -0.001 && n <= profile.height + 0.001
              : Math.abs(n) * 2 <= (i % 3 === 0 ? profile.width : profile.depth) + 0.001),
        );
        expect(valid, m.part).toBe(true);
      }
      const simpler = buildCityBuilding({
        ...profile,
        channels: 0,
        boss: 0,
        clips: 0,
        knuckle: 0,
        pilasters: 0,
        apronBay: 0,
      });
      expect(measure({ meshes: detail }).triangles).toBeGreaterThan(
        measure({ meshes: simpler }).triangles,
      );
    }
  });

  it("avoids interpenetration between turned buildings and reserves only two overhanging roofs and one temple", () => {
    const { mounts, pads } = surveyDistrict();
    expect(mounts.filter((m) => m.profile.lip > 0).map((m) => m.id)).toEqual(["senate", "forum"]);
    expect(pads.filter((p) => p.id === "temple")).toHaveLength(1);
    expect(new Set(pads.map((p) => p.id)).size).toBe(pads.length);
    expect(pads.length).toBeGreaterThan(240);
    for (const [i, p] of pads.entries()) {
      const overlap = pads
        .slice(i + 1)
        .find(
          (q) =>
            Math.abs(p.x - q.x) * 2 < p.width + q.width &&
            Math.abs(p.z - q.z) * 2 < p.depth + q.depth,
        );
      expect(overlap).toBeUndefined();
    }
    const terrain = buildCityTerrain({ pads, lod: 1 });
    for (const p of pads) expect(terrain.heightAt(p.x, p.z)).toBeCloseTo(p.y, 3);
    const sky = buildSkyline(mounts, wiring, 0, 0);
    const map = new Map(pads.map((p) => [p.id, p]));
    for (const m of sky) {
      for (const s of m.surfaces ?? []) {
        const pad = map.get(s.part.split(".")[0] ?? "");
        if (!pad) throw Error("Missing foundation " + s.part);
        for (let k = s.firstIndex; k < s.firstIndex + s.indexCount; k++) {
          const v = Number(m.indices[k]) * 3;
          const x = Number(m.positions[v]),
            y = Number(m.positions[v + 1]),
            z = Number(m.positions[v + 2]);
          if (
            Math.abs(x - pad.x) * 2 > pad.width + 0.001 ||
            Math.abs(z - pad.z) * 2 > pad.depth + 0.001 ||
            y < pad.y - 0.001
          )
            throw Error("Envelope breach " + s.part);
        }
      }
    }
  }, 16000);
  it("transfers one district and invariant aperture assignments under all three skies", async () => {
    const shots = new Set<string>(),
      cameras = new Set<string>(),
      powers: number[] = [];
    for (const p of coruscantGallery.presets) {
      const output = await coruscantGallery.build(p.values);
      expect(admittedStage(output.stage)).toEqual(output.stage);
      shots.add(silhouette(output.meshes));
      cameras.add(JSON.stringify(output.stage?.camera));
      powers.push(output.meshes.find((m) => m.surfaceMap?.emissionMask)?.emission ?? 0);
      const size = measure(output);
      expect(size.bytes).toBeLessThan(39 * 1024 ** 2);
      expect(size.triangles).toBeLessThan(325000);
      expect(output.meshes.length).toBeLessThan(56);
      expect(output.facts?.["Jedi Temple · height"]).toBeGreaterThan(620);
    }
    expect(cameras.size).toBe(1);
    expect(shots.size).toBe(1);
    expect(Number(powers[0])).toBeLessThan(Number(powers[1]));
    expect(Number(powers[1])).toBeLessThan(Number(powers[2]));
  }, 20000);
  it("handles a new relief, edits height, retains silhouettes and fits all three levels under budget", () => {
    let last = Infinity;
    for (const lod of [0, 1, 2] as const) {
      const out = buildCoruscant({
        ...cityDefault,
        rise: 125,
        lod,
        phase: 71,
        seed: 489,
        baseY: -363,
        network: 0,
        occupancy: 0,
        seam: 26,
        coverage: 621,
      });
      const stats = measure(out);
      expect(stats.triangles).toBeLessThan(last);
      expect(out.facts?.["Overhanging civic roofs"]).toBe(2);
      last = stats.triangles;
    }
  }, 20000);
});
