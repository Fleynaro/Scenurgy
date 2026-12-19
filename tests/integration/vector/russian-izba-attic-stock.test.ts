import { expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { openVectorGeneration, type VectorMap } from "@scenurgy/generation-pack";
import cards from "../../../asset-packs/russia/izba/gallery";
import { decodeIzba, izbaRoofSection } from "../../../asset-packs/russia/izba/parameters";
import { surveyIzba } from "../../../asset-packs/russia/izba/survey";

function firstHit(draws: readonly GalleryMesh[], x: number, y: number) {
  let nearest: { part: string; z: number; room: number | undefined } | undefined;
  for (const { indices, positions, surfaces } of draws) {
    for (const range of surfaces ?? []) {
      const end = range.firstIndex + range.indexCount;
      for (let k = range.firstIndex; k < end; k += 3) {
        const a = 3 * Number(indices[k]),
          b = 3 * Number(indices[k + 1]),
          c = 3 * Number(indices[k + 2]);
        const ax = Number(positions[a]),
          ay = Number(positions[a + 1]);
        const bx = Number(positions[b]),
          by = Number(positions[b + 1]);
        const cx = Number(positions[c]),
          cy = Number(positions[c + 1]);
        const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (Math.abs(area) < 1e-8) continue;
        const u = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area;
        const v = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        const z =
          Number(positions[a + 2]) * (1 - u - v) +
          Number(positions[b + 2]) * u +
          Number(positions[c + 2]) * v;
        if (!nearest || z > nearest.z) nearest = { part: range.part, z, room: range.windowRoom };
      }
    }
  }
  return nearest;
}

function apertures(meshes: readonly GalleryMesh[]) {
  const values = [];
  for (const m of meshes)
    for (const s of m.surfaces ?? []) {
      if (!/^roof\.front\.window\d+\.pane$/.test(s.part)) continue;
      const lo = [Infinity, Infinity],
        hi = [-Infinity, -Infinity];
      for (let k = s.firstIndex; k < s.firstIndex + s.indexCount; k++) {
        const a = 3 * Number(m.indices[k]);
        for (const j of [0, 1] as const) {
          lo[j] = Math.min(Number(lo[j]), Number(m.positions[a + j]));
          hi[j] = Math.max(Number(hi[j]), Number(m.positions[a + j]));
        }
      }
      values.push({
        id: s.part,
        x: (Number(lo[0]) + Number(hi[0])) / 2,
        y: (Number(lo[1]) + Number(hi[1])) / 2,
        w: Number(hi[0]) - Number(lo[0]),
        h: Number(hi[1]) - Number(lo[1]),
      });
    }
  return values;
}

it("fits old impossible triples to the real heel and rake while keeping doors, foundations and borders", async () => {
  const p = decodeIzba({ width: 4.8, depth: 6, pitch: 27, attic: 3, entrance: "front", hip: 0 });
  const roof = izbaRoofSection(p),
    slope = roof.slope,
    b = p.width / 2;
  const oldWidth = Math.min(0.77, (p.width * 0.39) / 3),
    oldX = oldWidth * 1.29 + oldWidth / 2;
  const rise = b * slope,
    heel = roof.top - rise;
  // Retained baseline relationship: the old outer window extended above the board slope.
  expect(heel + 0.42 * rise + Math.min(1.18, 0.42 * rise) / 2).toBeGreaterThan(
    roof.top - oldX * slope + 0.1,
  );

  const card = cards[0];
  if (!card) throw Error("Missing Izba");
  for (const [index, lod] of ["near", "mid", "far"].entries()) {
    const m = await card.build({ ...p, seed: 387, lod });
    const openings = apertures(m.meshes);
    expect(openings.length).toBeGreaterThan(0);
    expect(openings.length).toBeLessThanOrEqual(3);
    expect(
      openings.length < 3 || openings.every((a) => a.h < Math.min(1.18, 0.42 * rise) - 0.02),
    ).toBe(true);
    const actual = surveyIzba(p, 387, index, true),
      blind = surveyIzba({ ...p, attic: 0 }, 387, index, true);
    const unrelated = (part: string) => !/^roof\.(?:front|rear)(?:$|\.board|\.window)/.test(part);
    expect(actual.d.shapes.filter((s) => unrelated(s.id))).toEqual(
      blind.d.shapes.filter((s) => unrelated(s.id)),
    );
    expect(actual.d.galleryControls).toEqual(blind.d.galleryControls);
    expect(actual.bearings).toEqual(blind.bearings);
    for (const a of openings) {
      expect(a.y + a.h / 2).toBeLessThan(roof.top - slope * (Math.abs(a.x) + a.w / 2) - 0.07);
      expect(a.y - a.h / 2).toBeGreaterThan(heel + 0.12);
      const hit = firstHit(m.meshes, a.x + a.w * 0.23, a.y - a.h * 0.17);
      expect(hit?.part).toBe(a.id);
      expect(hit?.room).toBe(4);
      expect(hit?.z).toBeCloseTo(p.depth / 2 - 0.052, 4);
      const outside = a.x + a.w / 2 + 0.065;
      expect(firstHit(m.meshes, outside, a.y - a.h * 0.17)?.part).toMatch(
        /^roof\.front(?:$|\.board)/,
      );
    }
  }
});

it("uses the same recessed service window on the actual generated timber houses", async () => {
  const map: VectorMap = {
    version: 1,
    mode: "exterior",
    seed: 138,
    context: { region: "russia", era: "modern", density: 0.47, urbanDetail: 0.91, cost: 0.36 },
    features: [
      {
        id: "Ural",
        kind: "area",
        role: "settlement",
        points: [
          { x: -174, z: -166 },
          { x: 310, z: -166 },
          { x: 310, z: 306 },
          { x: -174, z: 306 },
        ],
      },
    ],
  };
  const page = await openVectorGeneration(map).page({ page: { x: 0, z: 0 }, lod: 1 });
  expect(page.issues).toEqual([]);
  const homes = page.instances.filter(
    (i) => i.classId === "house" && i.providerId === "russia.izba",
  );
  const witnesses = [];
  for (const h of homes)
    for (const a of apertures(h.meshes)) {
      const hit = firstHit(h.meshes, a.x + a.w * 0.23, a.y - a.h * 0.17);
      expect(hit?.part).toBe(a.id);
      expect(hit?.room).toBe(4);
      expect(hit?.z).toBeCloseTo(Number(h.params?.depth) / 2 - 0.052, 4);
      witnesses.push(h.id);
    }
  expect(witnesses.length).toBeGreaterThan(4);
  console.log(
    "GeneratedAtticWitness",
    JSON.stringify({
      seed: map.seed,
      page: { x: 0, z: 0 },
      homes: homes.length,
      lights: witnesses.length,
      first: witnesses[0],
    }),
  );
}, 45000);
