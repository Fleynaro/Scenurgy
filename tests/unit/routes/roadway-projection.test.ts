import { createHash } from "node:crypto";
import { it, expect } from "vitest";
import {
  buildInterchange,
  buildRoadway,
  projectRoadway,
  projectInterchange,
  type RoadNetwork,
} from "@scenurgy/routes-pack/roadway";
const curve = {
  origin: [-8.75, 5.25, 12.5],
  length: 22.5,
  heading: 37.5,
  bend: -41,
  rise: 1.125,
  easing: 1,
  bank: 3,
} as const;
const row = {
  lanes: 3,
  laneWidth: 2.875,
  walkLeft: 1.125,
  walkRight: 1.5,
  curb: 0.125,
  seed: 9201,
  reflectorPitch: 0,
  crackDensity: 0.2,
} as const;
const graph = {
  nodes: [
    { id: "a", at: [-17, 3.125, -10] },
    { id: "b", at: [15, 3.125, 14] },
  ],
  edges: [
    {
      id: "quay",
      from: "a",
      to: "b",
      bridge: { depth: 0.325, piers: 0, girderCount: 0, railHeight: 0.85 },
    },
  ],
} satisfies RoadNetwork;
const planar = { origin: [8.5, 1.875, -26], heading: 90, length: 10, rise: 0.5 } as const;
const solo = { walkLeft: 0, walkRight: 0, lanes: 1, shoulder: 0, crackDensity: 0 } as const;

// Hash the emitted buffers as bytes, not rounded numbers. Include finishes,
// indexed semantic cuts and the complete named attachment frames too.
function signature(
  value: Pick<Awaited<ReturnType<typeof buildRoadway>>, "meshes" | "ports" | "contact">,
  original = false,
) {
  const digest = createHash("sha256").update(value.contact).update(JSON.stringify(value.ports));
  for (const batch of value.meshes) {
    const { positions, indices, normals, ...ranges } = batch;
    // Only the opt-in observer treatment postdates the golden sample.
    // Keep every previously recorded byte, including all base swatches.
    if (original) delete (ranges as { stock?: string }).stock;
    if (!normals) throw new Error("Missing normals");
    digest
      .update(
        JSON.stringify([
          positions.length,
          normals.length,
          indices.BYTES_PER_ELEMENT,
          indices.length,
          ranges,
        ]),
      )
      .update(positions)
      .update(normals)
      .update(indices);
  }
  return digest.digest("hex");
}

// Fixed before extraction, when the only path to these bytes was async
// SDK sealing. Comparing two consumers of the same new code is not enough.
const old = [
  "2d4935c9b2f2832e7e519491e00b4d8ec2465d8c593c6589d053c131c416472e",
  "05eeedd8eb4248372b9c9a3c86f30ceb7ba922e926d22494358ede52493a4a0b",
  "22abb45568be8994217a363215cf622f4bcf41b4c0ce54725f8b80878baf8e7b",
];
// Pin the extended inspection stream independently. A missing, stale or
// substituted treatment in *both* producers must not slip past equivalence.
const withTreatments = [
  "f9fd11e63ed2f96c787b26832c6d9bcafe4abb0ca9cc7bf16c7a02667f80c93d",
  "af972da352859aef673361b8c0dcad4179fa0b01d82a9a54f44c0765440fe579",
  "c32ff7264f5637b6e930ba0f1518c41f2081a7e40366b00b774a919c6acad942",
];
it.each([0, 1, 2] as const)(
  "preserves elevated, rotated and graded route streams and seals at LOD %i",
  async (lod) => {
    const paired = { ...row, walkRight: row.walkLeft };
    const walk = projectRoadway(curve, row, lod);
    const plane = projectRoadway(planar, solo, lod, undefined, "vertical-planar");
    const network = projectInterchange(graph, paired, lod);
    const sealed = await buildRoadway(curve, row, lod);
    const grade = await buildRoadway(planar, solo, lod, undefined, "vertical-planar");
    const bridge = await buildInterchange(graph, paired, lod);
    const digest = createHash("sha256"),
      extended = createHash("sha256");
    for (const [projection, result] of [
      [walk, sealed],
      [plane, grade],
      [network, bridge],
    ] as const) {
      const expected = signature(result);
      expect(signature(projection)).toBe(expected);
      expect(projection.ports).toEqual(result.ports);
      expect(projection).not.toHaveProperty("recipe");
      expect(projection).not.toHaveProperty("construction");
      digest.update(result.recipe.digest).update(result.digest).update(signature(result, true));
      extended.update(result.recipe.digest).update(result.digest).update(expected);
    }
    expect(digest.digest("hex")).toBe(old[lod]);
    expect(extended.digest("hex")).toBe(withTreatments[lod]);
    expect(walk.damaged).toEqual(sealed.damaged);
    expect(network.gaps).toEqual(bridge.gaps);
    expect(network.joins).toBe(bridge.joins);
    // Consumers own their scratch data; projection is not a pooled mutable
    // recipe or a source of authority for the next independent construction.
    const original = signature(sealed);
    walk.contact.fill(0);
    walk.meshes[0]?.positions.fill(0);
    expect(signature(projectRoadway(curve, row, lod))).toBe(original);
    expect(signature(sealed)).toBe(original);
  },
);
it("retains grade, centering, physical profile and abort controls", async () => {
  const steep = { length: 10, rise: 1, easing: 1 };
  const limited = { gradeLimit: 0.1 };
  expect(() => projectRoadway(steep, limited)).toThrow(/grade/u);
  await expect(buildRoadway(steep, limited)).rejects.toThrow(/grade/u);
  expect(() => projectInterchange(graph, row)).toThrow(/centered/u);
  await expect(buildInterchange(graph, row)).rejects.toThrow(/centered/u);
  expect(() => projectRoadway(curve, row, 1, undefined, "vertical-planar")).toThrow(
    /Vertical grade/u,
  );
  const abort = new AbortController();
  const reason = new Error("retire both proposals");
  abort.abort(reason);
  expect(() => projectRoadway(curve, row, 0, abort.signal)).toThrow(reason);
  expect(() => projectInterchange(graph, {}, 2, abort.signal)).toThrow(reason);
  await expect(buildInterchange(graph, {}, 2, abort.signal)).rejects.toBe(reason);
});
