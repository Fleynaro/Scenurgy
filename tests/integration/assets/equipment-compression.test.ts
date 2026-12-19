import { it, expect } from "vitest";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { outwardTriangle } from "@scenurgy/asset-sdk";
import { buildEquipmentBody } from "@scenurgy/characters-deprecated-pack/equipment";
import city, { outfits as commuter } from "@scenurgy/wardrobe-deprecated-pack/wearables";
import patrol, { outfits as fleet } from "@scenurgy/star-wars-pack/wearables";

for (const lod of ["near", "mid", "far"] as const)
  it("retains full welded sleeves on a short-limbed body at " + lod, async () => {
    // On the finest rig, offsetting every shoulder vertex equally can fold
    // an otherwise valid face even at 1/512 of the requested outer depth.
    const body = await buildEquipmentBody("species", { mossling: 1, height: 1.45, lod });
    expect(body.model.rig.stature).toBeCloseTo(0.9135, 6);
    const source = body.model.meshes.find((m) =>
      m.surfaces?.some((s) => s.part === "leftUpperArm"),
    );
    if (!source?.surfaces) throw Error("Missing shared sleeve surface");
    for (const [offers, set] of [
      [city, commuter[0]],
      [patrol, fleet[0]],
    ] as const) {
      if (!set) throw Error("Missing full preset");
      const items = set.providers.map((provider) => ({ provider }));
      const out = composeOutfit(body, offers, items);
      expect(out.facts?.Equipped).toBe(items.length);
      const layers = offers.filter(
        (p) => set.providers.includes(p.id) && p.coverage.includes("leftUpperArm"),
      );
      const depth = layers.reduce((d, p) => d + p.clearance + p.thickness, 0);
      const retained = Math.max(...layers.map((p) => 1 - p.fit.compression));
      const bySource = new Map<number, Float32Array>();
      let joined = 0,
        lo = Infinity,
        hi = 0;
      for (const region of ["chest", "leftUpperArm", "rightUpperArm"]) {
        const range = source.surfaces.find((s) => s.part === region);
        const draw = out.meshes.find(
          (m) => m.fitRegion === region && m.indices.length === range?.indexCount,
        );
        if (!range || !draw?.normals) throw Error("Missing fitted surface " + region);
        // Compare to the actual source index stream, not another generated
        // shell: dropping a folded face or flipping it must not pass.
        const ids = source.indices.subarray(range.firstIndex, range.firstIndex + range.indexCount);
        const keys = Array.from(new Set(ids)).sort((a, b) => a - b);
        expect(draw.positions.length).toBe(3 * keys.length);
        expect(draw.indices.every((v, i) => keys[v] === ids[i])).toBe(true);
        for (let i = 0; i < draw.indices.length; i += 3)
          if (!outwardTriangle(draw.positions, draw.normals, draw.indices, i))
            throw Error("Folded " + region + " triangle at " + String(i));
        for (const [k, key] of keys.entries()) {
          const xyz = draw.positions.subarray(3 * k, 3 * k + 3);
          const prior = bySource.get(key);
          if (prior) {
            joined++;
            expect(xyz).toEqual(prior);
          } else bySource.set(key, xyz);
          const delta = Math.hypot(
            ...xyz.map((v, j) => v - (source.positions[3 * key + j] ?? NaN)),
          );
          lo = Math.min(lo, delta);
          hi = Math.max(hi, delta);
        }
      }
      expect(joined).toBeGreaterThan(0);
      expect(lo).toBeGreaterThanOrEqual(depth * retained - 1e-7);
      expect(hi).toBeCloseTo(depth, 6);
      if (lod === "near") {
        const strict = offers.map((p) => ({ ...p, fit: { ...p.fit, compression: 0 } }));
        expect(() => composeOutfit(body, strict, items)).toThrow(/Folded/);
      }
    }
  });
