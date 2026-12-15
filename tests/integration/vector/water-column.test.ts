import { describe, expect, it, vi } from "vitest";
import { openVectorGeneration, pageBounds, type VectorMap } from "@scenurgy/generation-pack";
import { surfaceFor, surfaceMeshes } from "@scenurgy/generation-pack/terrain";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";

function area(
  role: "sea" | "land" | "lake" | "mountain",
  top: number,
  bottom: number,
  id: string = role,
) {
  return {
    kind: "area" as const,
    role,
    id,
    points: [
      { x: -680, z: top },
      { x: 423, z: top },
      { x: 423, z: bottom },
      { x: -680, z: bottom },
    ],
  };
}

const sea = area("sea", -997, 938);
const cape = area("land", -44, 460);
const island = area("land", -284, -89, "shelter");
const cliffs = area("mountain", -42, 296);
const lake = area("lake", 24, 73);
const river = {
  kind: "line" as const,
  role: "river" as const,
  id: "inlet",
  width: 26,
  points: [
    { x: -128, z: 33 },
    { x: -128, z: -93 },
  ],
};

function world(...features: VectorMap["features"]): VectorMap {
  return { version: 1, mode: "exterior", seed: 46671, features, context: { density: 0 } };
}

function edge(map: VectorMap, x = -1, z = -1, far = false, apron = false) {
  const bounds = pageBounds({ x, z });
  const opening = apron ? pageBounds({ x: -2, z }) : undefined;
  const fields = surfaceMeshes(
    bounds,
    surfaceFor(map),
    () => false,
    undefined,
    undefined,
    far,
    opening,
  );
  const row = new Map<number, number[]>();
  const list = fields.filter((i) => i.classId === "water");
  expect(list).toHaveLength(1);
  const sheet = list[0]?.meshes[0];
  if (!sheet || !sheet.colors) throw Error("Missing water");
  const vertex = sheet.positions;
  for (let i = 0; i < vertex.length; i += 3) {
    if (Number(vertex[i]) + bounds.min.x !== -128) continue;
    const v = (4 * i) / 3;
    const rgb = Array.from(sheet.colors.subarray(v, v + 3));
    row.set(Number(vertex[i + 2]) + bounds.min.z, rgb);
  }
  return [...row].sort((a, b) => a[0] - b[0]);
}

function shade(row: ReturnType<typeof edge>, z: number) {
  const rgb = row.find(([at]) => at === z)?.[1];
  if (!rgb) throw Error("Expected wet station: " + String(z));
  return { r: Number(rgb[0]), g: Number(rgb[1]), b: Number(rgb[2]) };
}

describe("Clipped water | optical bed and foreshore", () => {
  it("varies shore return without moving the same tide line or whitening a river mouth", () => {
    const sand = edge(world(sea, cape));
    const dark = edge(world(sea, cape, cliffs));
    const mud = edge(world(sea, cape, island));
    const mouth = edge(world(sea, cape, river));
    const inland = edge(world(sea, cape, lake), -1, 0);
    for (const coast of [sand, dark, mud]) expect(coast.at(-1)?.[0]).toBe(-44);
    expect(shade(sand, -52).g).toBeGreaterThan(shade(dark, -52).g + 0.04);
    expect(shade(sand, -52).g).toBeGreaterThan(shade(mud, -52).g + 0.04);
    expect(shade(sand, -108)).toEqual(shade(dark, -108));
    // MarineFinish starts breaking at linear red .058. Neither an
    // enclosed lake nor the mouth of a stream requests a surf crest.
    expect(shade(sand, -44).r).toBeGreaterThan(0.12);
    expect(shade(mud, -44).r).toBeLessThan(0.058);
    expect(shade(mouth, -44).r).toBeLessThan(0.058);
    expect(Math.max(...inland.map(([, rgb]) => Number(rgb[0])))).toBeLessThan(0.058);
    expect(shade(inland, 24).g).toBeGreaterThan(shade(inland, 44).g);
  });

  it("replays clipped pigment on a negative owner, the horizon and the 64 m zipper", () => {
    const bank = area("land", -43.625, 460);
    const map = world(sea, bank);
    const left = edge(map, -2);
    expect(left.at(-1)?.[0]).toBeCloseTo(-43.625, 6);
    expect(edge(map)).toEqual(left);
    expect(edge(world(bank, sea), -1, -1, true)).toEqual(left);
    expect(edge(map, -1, -1, true, true)).toEqual(left);
    const next = edge({ ...map, seed: map.seed + 1 });
    expect(next.map(([at]) => at)).toEqual(left.map(([at]) => at));
    expect(next).not.toEqual(left);
  });

  it("does not survey extra continental silhouettes in distant 64 m cells", () => {
    const map = world(sea, cape, cliffs);
    const field = surfaceFor(map);
    const bounds = pageBounds({ x: -1, z: -1 });
    const opening = pageBounds({ x: 1, z: 1 });
    // Warm only the exact terrain lattice and its normal halo. The oblique
    // clipped edges have not been probed. A second continental survey of
    // those points would cost fifteen signed-distance queries per miss.
    for (let x = -192; x <= 64; x += 64) for (let z = -192; z <= 64; z += 64) field.knot(x, z);
    const survey = vi.spyOn(field.landscape, "survey");
    const result = surfaceMeshes(bounds, field, () => false, undefined, undefined, true, opening);
    expect(result.find((i) => i.classId === "water")?.meshes[0]?.positions.length).toBeGreaterThan(
      0,
    );
    expect(survey).not.toHaveBeenCalled();
  });

  it("uses a single water mesh and keeps a mixed wet/dry native packet under 16 MiB", async () => {
    const stamp = { page: { x: -1, z: -1 }, epoch: 1, revision: 1, lod: 0 } as const;
    const result = await openVectorGeneration(world(sea, cape, cliffs, river)).page(stamp);
    expect(result.issues).toEqual([]);
    expect(
      result.instances.filter((i) => i.classId === "water").flatMap((i) => i.meshes),
    ).toHaveLength(1);
    const packet = readPacket({ stamp, result, elapsedMs: 0 }, stamp);
    expect(packetBytes(packet)).toBeLessThan(16 * 1024 * 1024);
  });
});
