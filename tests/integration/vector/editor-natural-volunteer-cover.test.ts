import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  LIMITS,
  openVectorGeneration,
  owner,
  pageBounds,
  type Area,
  type Instance,
  type Lod,
  type Page,
  type PageResult,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { createFeature } from "../../../apps/client/generation/vectors";

const cases = [
  { name: "River town", page: { x: -2, z: -2 }, role: "field", terrainRise: false },
  { name: "Western hillside quarter", page: { x: -3, z: 1 }, role: "forest", terrainRise: true },
] as const;

/** @param result - A real admitted projected page.
 * @returns Digest of the actual fixed hard faces, including bridges and water.
 * Compare geometry, not appearance or special collision metadata. */
function hardscape(result: PageResult) {
  const sha = createHash("sha256");
  for (const piece of result.instances) {
    if (!["terrain", "water", "road", "bridge", "public-paving"].includes(piece.classId)) continue;
    sha.update(JSON.stringify([piece.id, piece.at, piece.yaw]));
    for (const mesh of piece.meshes) {
      sha.update(mesh.part);
      for (const view of [mesh.positions, mesh.indices, mesh.normals]) {
        if (view) sha.update(Buffer.from(view.buffer, view.byteOffset, view.byteLength));
      }
    }
  }
  return sha.digest("hex");
}

/** @param name - Existing City Editor example from the public menu.
 * @param page - Signed owner touched by the test contour.
 * @param role - Natural woodland or grassland, not an installed yard.
 * @returns One drawn reserve with editable cover, shared by every test demand. */
function reserve(name: string, page: Page, role: "field" | "forest") {
  const base = russiaWorldExamples.find((e) => e.name.endsWith(name))?.map;
  if (!base) throw Error("Missing editor city: " + name);
  const { min, max } = pageBounds(page);
  // Cross two signed owners with a genuinely angled edge. The half-open
  // root test must not silently become a rectangular chunk exclusion.
  const contour = createFeature(base, "area", role, [
    { x: min.x + 3, z: min.z - 12 },
    { x: max.x - 9, z: min.z - 4 },
    { x: max.x - 12, z: max.z - 5 },
    { x: min.x + 13, z: max.z + 9 },
  ], 0);
  if (!contour || contour.kind !== "area") throw Error("Natural reserve cannot be drawn");
  return { base, contour };
}

/** @param base - Same authored editor city for the whole comparison.
 * @param contour - Drawn reserve, preserved verbatim except for its cover.
 * @param cover - Explicit absence versus a positive permitted amount.
 * @returns The ordinary generation input, with actual authored local precedence. */
function drawing(base: VectorMap, contour: Area, cover: number): VectorMap {
  return {
    ...base,
    features: [
      ...base.features,
      { ...contour, id: "literal-author-cover", priority: 4, context: { plantCover: cover } },
    ],
  };
}

/** @param i - Actually materialized plant from the default provider.
 * @returns True for fallback native shrubs and grass, not decorative furnishings. */
function volunteer(i: Instance) {
  return (i.classId === "grass" || i.classId === "shrub") && i.id.includes(":tuft:");
}

it.each(cases)("keeps the signed $role clearing literally bare in $name", async ({ name, page, role, terrainRise }) => {
  const { base, contour } = reserve(name, page, role);
  const allow = drawing(base, contour, 0.7),
    bare = drawing(base, contour, 0);
  const permission = [openVectorGeneration(allow), openVectorGeneration(bare)] as const;
  const survey = surfaceFor(allow).landscape;
  const positive: Instance[][] = [];
  for (const lod of [1, 0] as const satisfies readonly Lod[]) {
    const [planted, cleared] = await Promise.all(permission.map((r) => r.page({page,lod})));
    if (!planted || !cleared) throw Error("A real clearance page was not admitted");
    expect(planted.issues).toEqual([]);
    expect(cleared.issues).toEqual([]);
    expect(hardscape(cleared)).toBe(hardscape(planted));
    const inside = (a: Instance) => survey.survey(a.at)[role] <= 0;
    const native = planted.instances.filter((a) =>
      volunteer(a) && inside(a) && a.context?.plantCover === 0.7,
    );
    expect(native.length).toBeGreaterThan(12);
    expect(cleared.instances.filter((a) =>
      volunteer(a) && inside(a) && a.context?.plantCover === 0,
    )).toEqual([]);
    const grid = new SurfaceGrid(planted.bounds);
    for (const i of planted.instances)
      if (i.classId === "terrain" || i.classId === "water" || i.classId === "road")
        for (const m of i.meshes) Array.from(grid.add(i,m));
    const heights: number[] = [];
    for (const root of native) {
      expect(owner(root.at)).toEqual(page);
      expect(root.meshes.some((mesh) => mesh.indices.length >= 3)).toBe(true);
      const hit = grid.sample(root.at.x,root.at.z,root.at.y);
      expect(hit?.kind).toBe("terrain");
      expect(hit?.y).toBeCloseTo(root.at.y, 3);
      heights.push(root.at.y);
    }
    if (terrainRise) {
      expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.10);
      // A real neighboring non-reserve verge still receives the old fallback.
      expect(cleared.instances.filter((a) => volunteer(a) && !inside(a)).length)
        .toBeGreaterThan(5);
    }
    const stamp = { page, lod, revision: 1, epoch: 1 };
    const transfer = (result: PageResult) => packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp));
    expect(transfer(cleared)).toBeLessThan(LIMITS.pageBytes);
    positive.push(native);
  }
  expect(positive[0]?.map((i) => [i.id, i.at])).toEqual(positive[1]?.map((i) => [i.id, i.at]));
}, 45_000);
