import { expect, it } from "vitest";
import { createResolver, type ResolveRequest, type Resolved } from "@scenurgy/generation-pack";
import { buildWalkUpStreet, khrushchyovkaCards } from "@scenurgy/russia-pack/urban";

function witnessed(result: Resolved) {
  if (!result.asset) throw Error(result.issue.message);
  return result.asset;
}

const ask = {
  id: "street-window-control",
  seed: 399,
  classId: "apartment",
  providerId: "russia.khrushchyovka",
  context: { era: "modern", region: "russia" },
  lod: 2,
  params: { sections: 2, floors: 5, bays: 2, frontRate: 0 },
} as const satisfies ResolveRequest;

/** Independent cold order catches reuse of the wrong mesh for one owner.
 * The numeric stock seed is the established building-variation witness
 * for input 399; use the unchanged public Models Far card as the oracle. */
it("keeps ordinary Far exact after a local request and never substitutes the full Mid model", async () => {
  const stockSeed = 46254;
  const card = khrushchyovkaCards[0];
  if (!card) throw Error("Missing installed walk-up card");
  let byLod: ReadonlyMap<ResolveRequest["lod"], ReturnType<typeof witnessed>> | undefined;
  for (const order of [[2, 0, 1, 2], [1, 2, 0, 1]] as const) {
    const local = createResolver([], { domain: "exterior" });
    const results = new Map<ResolveRequest["lod"], ReturnType<typeof witnessed>>();
    for (const lod of order) {
      const result = witnessed(await local({ ...ask, lod }));
      const old = results.get(lod);
      if (old) expect(result.meshes).toEqual(old.meshes);
      results.set(lod, result);
    }
    if (byLod) expect(results).toEqual(byLod);
    byLod = results;
  }
  const far = byLod?.get(2);
  const mid = byLod?.get(1);
  const near = byLod?.get(0);
  if (!far || !mid || !near) throw Error("Missing Far/Medium/Near witness");
  const nativeFar = await card.build({ ...far.params, seed: stockSeed, lod: "far" });
  const profile = await buildWalkUpStreet(far.params, stockSeed);
  expect(far.meshes).toEqual(nativeFar.meshes);
  expect(mid.meshes).toEqual(profile.meshes);
  expect(near.meshes).toEqual(mid.meshes);
  expect(mid.meshes).not.toEqual(far.meshes);
  expect(mid.params).toEqual(far.params);
  expect([mid.min, mid.max, mid.anchor]).toEqual([far.min, far.max, far.anchor]);
  expect(mid.meshes.map((m) => m.material)).toEqual(far.meshes.map((m) => m.material));
  const tris = (a: ReturnType<typeof witnessed>) => a.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
  expect(tris(mid) - tris(far)).toBe(48 * 14);
});

it("does not change lift-slab stock on a closer page", async () => {
  const resolve = createResolver([], { domain: "exterior" });
  const request = { ...ask, providerId: "russia.brezhnevka", params: { sections: 1, floors: 8 } };
  const far = witnessed(await resolve(request));
  const medium = witnessed(await resolve({ ...request, lod: 1 }));
  expect(medium).toEqual(far);
});
