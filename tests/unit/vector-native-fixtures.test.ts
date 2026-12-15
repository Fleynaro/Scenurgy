import { isDeepStrictEqual } from "node:util";
import { describe, expect, it } from "vitest";
import { createResolver } from "@scenurgy/generation-pack/providers";
import { projectStaticFixture } from "@scenurgy/asset-sdk/gallery-provider";
import { fixtures } from "@scenurgy/streetscape-pack";
import street from "@scenurgy/streetscape-pack/gallery";
import civic from "@scenurgy/public-space-pack/gallery";
import service from "@scenurgy/utilities-pack/gallery";
import transit from "@scenurgy/transit-fixtures-pack/gallery";
import rural from "@scenurgy/rural-stock-pack/gallery";

describe("Static vector-world fixtures", () => {
  // Compare complete typed buffers, slot semantics and finishing, not merely
  // counts or bounds. This includes the family that stays on the linked path.
  for (const [pack, cards] of [
    ["streetscape", street],
    ["public-space", civic],
    ["utilities", service],
    ["transit-fixtures", transit],
    ["rural-stock", rural],
  ] as const) {
    for (const card of cards) {
      const providerId = pack + "." + card.id;
      it(
        providerId + " preserves its linked mid and far draws",
        async () => {
          const resolve = createResolver();
          for (const lod of [1, 2] as const) {
            const result = await resolve({
              id: "street:fixture",
              classId: card.id,
              providerId,
              lod,
              seed: 72591,
              context: { era: "scifi", cost: 0.45, royal: 0.2 },
            });
            if (result.issue) throw Error(result.issue.message);
            const reference = await card.build(result.asset.params);
            expect(isDeepStrictEqual(result.asset.meshes, reference.meshes)).toBe(true);
          }
        },
        15000,
      );
    }
  }

  it("requires actual in-bounds geometry, owned ranges and a bound finish", () => {
    const fixture = fixtures[0];
    if (!fixture) throw Error("No static fixture");
    const survey = fixture.native.buildNative({}, 2);
    const [mesh, ...others] = survey.geometry;
    if (!mesh) throw Error("No emitted batches");
    const validate = (batch: typeof mesh) =>
      projectStaticFixture({ ...survey, geometry: [batch, ...others] }, 2, fixture.id);
    expect(validate(mesh).length).toBeGreaterThan(0);
    const positions = mesh.positions.slice();
    positions[0] = 1e6;
    expect(() => validate({ ...mesh, positions })).toThrow();
    expect(() => validate({ ...mesh, surfaces: [] })).toThrow();
    expect(() => projectStaticFixture({ ...survey, palette: {} }, 2, fixture.id)).toThrow();
  });
});
