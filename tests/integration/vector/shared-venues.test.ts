import { createResolver, openVectorGeneration, owner, type Context, type ResolveRequest, type VectorMap } from "@scenurgy/generation-pack";
import { stadiumObligations } from "@scenurgy/generation-pack/urban";
import { describe, expect, it } from "vitest";

describe("shared civic venue providers", () => {
  it("resolves both distinct stocks in Russian and American modern contexts", async () => {
    const resolve = createResolver([], { domain: "exterior" });
    for (const region of ["russia", "american"] as const)
      for (const classId of ["circus", "stadium"]) {
        const id = region + ":" + classId;
        const fit = classId === "circus" ? { maxWidth: 33, maxDepth: 35 } :
          { maxWidth: 120, maxDepth: 145 };
        const req: ResolveRequest = {
          id, classId, seed: 29, lod: 1, context: { era: "modern", region }, ...fit,
        };
        const result = await resolve(req);
        expect(result.asset?.providerId, JSON.stringify(result.issue)).toBe("buildings." + classId);
        expect(result.asset?.meshes.length ?? 0).toBeGreaterThan(2);
      }
  });

  it("does not promise a circus on a narrow lot or install stadium stock in a medieval world", async () => {
    const resolve = createResolver([], { domain: "exterior" });
    const narrow = await resolve({ id: "narrow", classId: "circus", seed: 1,
      context: { era: "modern", region: "russia" }, maxWidth: 13, maxDepth: 18, lod: 2 });
    expect(narrow.issue?.code).toBe("conflict");
    const historic = await resolve({ id: "historic", classId: "stadium", seed: 1,
      context: { era: "medieval", region: "american" }, lod: 2 });
    expect(historic.issue?.code).toBe("conflict");
  });
});

describe("optional stadium reservation", () => {
  const rect = (extent: number) => [
    { x: -extent, z: -extent }, { x: extent, z: -extent },
    { x: extent, z: extent }, { x: -extent, z: extent },
  ];
  function fixture(seed: number, context: Context, side: number, role: "road" | "tram", park: boolean): VectorMap {
    return {
      version: 1, seed, mode: "exterior", context,
      features: [
        { id: "civic-city", kind: "area", role: "city", points: rect(side) },
        { id: "civic-collector", kind: "line", role, width: 14,
          points: [{ x: -300, z: 140 }, { x: 300, z: 140 }] },
        ...(park ? [{ id: "protected-field", kind: "area" as const, role: "field" as const,
          points: rect(325) }] : []),
      ],
    };
  }
  function layout(seed: number, context: Context, side = 340, role: "road" | "tram" = "road", park = false) {
    const map = fixture(seed, context, side, role, park);
    const authoredRoads = map.features.flatMap(f => f.kind === "line" && f.role === "road" ? [f] : []);
    return stadiumObligations({ map, contextAt: () => context, featuresFor: () => map,
      forPage: () => map, obligations: [], authoredRoads, zoningIssues: () => [] });
  }
  it("finds a real road-facing optional estate in both regions but not in every seed", () => {
    for (const region of ["russia", "american"] as const) {
      const context: Context = { region, era: "modern", density: 0.73, urbanDetail: 1 };
      const outcomes = Array.from({ length: 32 }, (_, i) => layout(i, context));
      const nominated = outcomes.find((x) => x.length > 0);
      if (!nominated) throw Error("No city stadium selected from thirty-two seeds");
      expect(nominated).toHaveLength(1);
      expect(nominated[0]?.need.classId).toBe("stadium");
      expect(nominated[0]?.optional).toBe(true);
      expect(nominated[0]?.approach?.depth).toBe(5);
      expect(outcomes.some((x) => x.length === 0)).toBe(true);
      for (const seed of [0, 1, 2, 3, 9, 11]) {
        expect(layout(seed, { ...context, density: 0 })).toEqual([]);
        expect(layout(seed, context, 145)).toEqual([]);
        expect(layout(seed, context, 340, "tram")).toEqual([]);
        expect(layout(seed, context, 340, "road", true)).toEqual([]);
      }
    }
  });
  it("installs a real optional stadium through the ordinary page generator", async () => {
    // The fixture requests a city and through road, not a predetermined venue.
    for (const region of ["russia", "american"] as const) {
      const context: Context = { region, era: "modern", density: 0.73, urbanDetail: 1 };
      let installed = false;
      let checks = 0;
      for (let seed = 0; seed < 32 && checks < 4 && !installed; seed++) {
        const nomination = layout(seed, context)[0];
        if (!nomination?.points[0]) continue;
        checks++;
        const map = fixture(seed, context, 340, "road", false);
        const town = openVectorGeneration(map);
        const result = await town.page({ page: owner(nomination.points[0]), lod: 1 });
        const venue = result.instances.find((instance) => instance.providerId === "buildings.stadium");
        if (!venue) continue;
        expect(result.issues).toEqual([]);
        expect(venue.meshes.length).toBeGreaterThan(2);
        const walk = result.instances.find((instance) => instance.id === venue.id + ":service");
        if (!walk) throw Error("A reserved venue must have a native route to its collector");
        expect(walk.providerId).toBe("base.public-paving");
        expect(walk.params?.depth).toBe(5);
        const lipZ = walk.at.z + Math.cos(walk.yaw) * 2.5;
        expect(Math.abs(lipZ - 140)).toBeCloseTo(7, 5);
        const point = { x: walk.at.x, z: 140 };
        const roadPage = await town.page({ page: owner(point), lod: 1 });
        expect(roadPage.issues).toEqual([]);
        expect(roadPage.instances.some((i) => i.source === "civic-collector" && i.classId === "road")).toBe(true);
        installed = true;
      }
      expect(installed, "No native optional stadium in " + region).toBe(true);
    }
  }, 45_000);
});
