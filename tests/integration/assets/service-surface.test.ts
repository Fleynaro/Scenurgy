import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { buildVenatorInspection } from "@scenurgy/star-wars-pack/levels/venator/installation";
import {
  lucrehulkGallery,
  lucrehulkConstruction,
  decodeLucrehulkParameters,
} from "@scenurgy/star-wars-pack/spacecraft/lucrehulk";

/** Extract actual selectable triangle ranges, not a drawing's nominal
 * sampler. The first owner of a material batch need not be a wall part.
 * @param meshes - Measured native Models packet. @param keep - Owner filter.
 * @returns One observation per triangle, independent of vertex sharing. */
function survey(meshes: readonly GalleryMesh[], keep: RegExp) {
  const result: {
    name: string;
    low: number;
    high: number;
    y: number;
    depth: number;
    energy: number;
  }[] = [];
  for (const m of meshes) {
    const ranges = m.surfaces ?? [{ part: m.part, firstIndex: 0, indexCount: m.indices.length }];
    for (const r of ranges) {
      if (!keep.test(r.part)) continue;
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i += 3) {
        const at = (j: number, k: number) => m.positions[3 * (m.indices[i + j] ?? NaN) + k] ?? NaN;
        const y = [at(0, 1), at(1, 1), at(2, 1)] as const;
        result.push({
          name: r.part,
          low: Math.min(...y),
          high: Math.max(...y),
          y: (y[0] + y[1] + y[2]) / 3,
          depth: at(0, 2),
          energy: m.emission ?? 0,
        });
      }
    }
  }
  return result;
}

/** @param meshes - Draws in model order. @returns Geometry digest without
 * pigments or emittance, which are allowed to change with the switch. */
function topology(meshes: readonly GalleryMesh[]) {
  const h = createHash("sha256");
  for (const m of meshes) h.update(m.positions).update(m.indices);
  return h.digest("hex");
}

it("fits sparse non-periodic Lucrehulk posts on the outer wall only and sheds them at far", () => {
  for (const galleryCount of [16, 26, 36]) {
    for (const detailSeed of [0, 739, 65535]) {
      const construction = lucrehulkConstruction(
        decodeLucrehulkParameters({ galleryCount, detailSeed }),
      );
      const posts = construction.parts.filter(
        (p) => p.id.endsWith(".post") && p.id.includes(".sector"),
      );
      expect(posts.length).toBeGreaterThanOrEqual(4);
      expect(posts.length).toBeLessThanOrEqual(2 * Math.ceil(galleryCount / 3));
      expect(posts.every((p) => p.parent === "trench")).toBe(true);
      const joints = posts
        .filter((p) => p.id.startsWith("port."))
        .map((p) => Math.atan2(p.pose.position[0], p.pose.position[2]));
      const gaps = joints.slice(1).map((a, i) => Math.abs(a - (joints[i] ?? NaN)));
      expect(new Set(gaps.map((j) => j.toFixed(5))).size).toBeGreaterThan(1);
      const [near, mid, far] = construction.lods;
      expect(
        posts.every((p) => near?.exactParts.includes(p.id) && mid?.exactParts.includes(p.id)),
      ).toBe(true);
      expect(far?.exactParts.some((id) => id.includes(".sector"))).toBe(false);
    }
  }
});

it("keeps both ring charts low-profile, with aperture clusters on multiple decks and no baked fixtures", async () => {
  const output = await lucrehulkGallery.build({ lod: "near" });
  const dark = await lucrehulkGallery.build({
    lod: "near",
    beaconLight: 0,
    windowLight: 0,
    driveLight: 0,
  });
  expect(topology(output.meshes)).toEqual(topology(dark.meshes));
  const features = survey(output.meshes, /\.sector[0-9]+\./u);
  const plates = features.filter((f) => !f.name.endsWith(".post"));
  expect(plates.every((f) => f.high - f.low < 18)).toBe(true);
  for (const outer of [true, false]) {
    const lit = features.filter((f) => f.name.includes(".rim.") === outer && f.energy > 0);
    expect(lit.every((f) => /\.(lamp|signal)$/u.test(f.name))).toBe(true);
    expect(new Set(lit.map((f) => Math.round(f.y))).size).toBeGreaterThan(outer ? 12 : 45);
  }
  expect(survey(dark.meshes, /\.sector[0-9]+\./u).every((f) => !f.energy)).toBe(true);
}, 15000);

it("replaces the Venator's repeated dividers from both aft shoulders to the bow, not its frame", async () => {
  const packet = await buildVenatorInspection({ length: 1000 });
  const lampsOff = await buildVenatorInspection({ length: 1000, runningLights: false });
  expect(topology(lampsOff.meshes)).toEqual(topology(packet.meshes));
  const panels = survey(packet.meshes, /ServiceBank$/u);
  const dark = survey(lampsOff.meshes, /ServiceBank$/u);
  expect(dark.length).toBe(panels.length);
  expect(dark.every((f) => !f.energy)).toBe(true);
  for (const side of ["port", "starboard"]) {
    const strip = panels.filter((f) => f.name === side + "ServiceBank");
    const lights = strip.filter((f) => f.energy > 0);
    expect(lights.some((f) => f.depth < -278)).toBe(true);
    expect(lights.some((f) => f.depth > 380)).toBe(true);
    expect(new Set(lights.map((f) => Math.round(f.y * 10))).size).toBeGreaterThan(30);
    // Only the 15 pairs of carrier-bed triangles span a full cross section.
    // A tall web or a recurring raised post would immediately add more.
    const tall = strip.filter((f) => f.high > 5.8 && f.low < -5.8);
    expect(tall.length).toBe(30);
  }
  const mid = survey((await buildVenatorInspection({ lod: "mid" })).meshes, /ServiceBank$/u);
  const far = survey((await buildVenatorInspection({ lod: "far" })).meshes, /ServiceBank$/u);
  expect(mid.length).toBeLessThan(panels.length / 3);
  expect(far.length).toBeLessThan(mid.length / 3);
  expect(far.every((f) => !f.energy)).toBe(true);
}, 15000);
