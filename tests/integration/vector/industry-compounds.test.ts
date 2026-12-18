import {
  createResolver,
  openVectorGeneration,
  type Area,
  type Line,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { industrialObligations } from "@scenurgy/generation-pack/urban";
import { readPacket } from "../../../apps/client/generation/packet";
import { describe, expect, it } from "vitest";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";

const quad = (x: number, z: number, w: number, d: number) => [
  { x, z },
  { x: x + w, z },
  { x: x + w, z: z + d },
  { x, z: z + d },
];
const city: Area = {
  id: "industry-city",
  kind: "area",
  role: "city",
  points: quad(-680, -680, 1360, 1360),
};
const district: Area = {
  id: "industry-east-bank",
  kind: "area",
  role: "context",
  points: quad(828, -187, 300, 380),
  context: { industry: 0.92 },
};
const road: Line = {
  id: "industry-service-road",
  kind: "line",
  role: "road",
  width: 12,
  points: [
    { x: 836, z: -220 },
    { x: 836, z: 220 },
  ],
};
const map = (
  seed: number,
  features = [city, district, road] as VectorMap["features"],
): VectorMap => ({
  version: 1,
  mode: "exterior",
  seed,
  context: { era: "modern", region: "russia", density: 0.65 },
  features,
});
const witness = (m: VectorMap) => {
  const {prepared,issues}=prepareMap(m);
  expect(issues).toEqual([]);
  if(!prepared)throw Error("Invalid authored industry document");
  return industrialObligations(prepared);
};

describe("Compound stock and automatic industrial leases", () => {
  it("uses a size-eligible marked lease without making presence mandatory", () => {
    const admitted = Array.from(
      { length: 72 },
      (_, seed) => witness(map(seed))[0],
    );
    const refinery = admitted.filter((o) => o?.need.classId === "refinery");
    expect(refinery.length).toBeGreaterThan(2);
    expect(admitted.some((o) => o === undefined)).toBe(true);
    expect(
      new Set(refinery.map((o) => o?.need.params?.width)).size,
    ).toBeGreaterThan(1);
    const village = { ...city, points: quad(420, -200, 230, 500) };
    for (let seed = 0; seed < 20; seed++)
      expect(witness(map(seed, [village, district, road]))).toEqual([]);
    expect(witness(map(15, [city, district]))).toEqual([]);
    expect(witness(map(15, [city, road]))).toEqual([]);
  });

  it("resolves independent scenery from the same contract and preserves loaded emitter data", async () => {
    const resolve = createResolver([], { domain: "exterior" });
    const test = async (classId: "thermal" | "refinery") => {
      const req = {
        id: classId,
        classId,
        providerId: "buildings." + classId,
        context: { era: "modern", region: "american" as const },
        seed: 94,
        lod: 1 as const,
      };
      const asset = (await resolve(req)).asset;
      if (!asset) throw Error("Expected native " + classId);
      expect(asset.meshes.length).toBeGreaterThan(3);
      expect((await resolve({ ...req, maxWidth: 60 })).issue?.code).toBe(
        "conflict",
      );
      return asset;
    };
    const thermal = await test("thermal"),
      refinery = await test("refinery");
    expect(thermal.outlets?.length).toBeGreaterThan(0);
    expect(refinery.outlets).toBeUndefined();
    const stamp = {
      page: { x: 0, z: 0 },
      lod: 1 as const,
      revision: 1,
      epoch: 1,
    };
    const empty = await openVectorGeneration(map(11, [])).page(stamp);
    const result = {
      ...empty,
      instances: [
        {
          id: "plant",
          classId: thermal.classId,
          providerId: thermal.providerId,
          at: { x: 0, y: 0, z: 0 },
          yaw: 0.75,
          meshes: thermal.meshes,
          ...(thermal.outlets && { outlets: thermal.outlets }),
        },
      ],
    };
    expect(
      readPacket({ stamp, result, elapsedMs: 0 }, stamp).result.instances[0]
        ?.outlets,
    ).toEqual(thermal.outlets);
  }, 20_000);
});
