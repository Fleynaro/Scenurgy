import { describe, expect, it } from "vitest";
import { validateBuiltAsset } from "@scenurgy/asset-sdk";
import type { PreparedAsset, ProviderData } from "@scenurgy/asset-sdk";
import { canonicalHash, parseWorldSeed } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import {
  decodeVenatorRefitRecipe,
  linkVenatorRefit,
  refitSymbols,
  venatorRefitDesign,
  venatorRefitProvider,
} from "@scenurgy/star-wars-pack/spacecraft/venator-refit";
import {
  axisHit,
  budget,
  dorsalHit,
  draws,
  fixture,
  geometryDigest,
  triangleCount,
  witness,
} from "./starship-probes";

/** Isolate the SDK exterior, not the gallery's mounted siblings. Deliberately
 * use a distinct test pin: the refit must never replace a v1 world operation. */
async function refit() {
  const { input, control } = await fixture("venator");
  const adapter = linkVenatorRefit({
    namespace: "star-wars",
    version: "1.17.0",
    digest: await canonicalHash([venatorRefitProvider, venatorRefitDesign, refitSymbols]),
  });
  const operation = adapter.open();
  async function prepare(params: ProviderData, seed = 1729) {
    return witness(
      await operation.prepare({ ...input, params, seed: parseWorldSeed(seed) }, control),
    );
  }
  async function build(prepared: PreparedAsset, level: number) {
    const built = witness(
      await adapter.open().build({ prepared, level, budget, token: input.token }, control),
    );
    validateBuiltAsset(prepared, built, { maxBytes: budget.bytes, maxTriangles: budget.triangles });
    return built;
  }
  return { prepare, build, operation, input, control };
}

/** @param p - Actual ship contact stock. @param at - Point inside a meaningful
 * clearance, not a point on its boundary. @returns All enclosing box owners. */
function enclosing(p: PreparedAsset, at: Vec3) {
  return p.construction.colliders.flatMap((c) => {
    if (c.response !== "solid" || c.shape.kind !== "box")
      throw Error("Unexpected hull contact stock");
    const { position, rotation } = c.pose;
    if (rotation[3] !== 1) throw Error("Expected ship-local axis aligned contacts");
    const size = c.shape.size;
    return at.every((v, i) => Math.abs(v - Number(position[i])) * 2 < Number(size[i]))
      ? [c.part]
      : [];
  });
}

describe("Venator flight-deck refit", () => {
  it("retains all original v1 geometry bytes and rejects replay across editions", async () => {
    const old = await fixture("venator");
    const recipe = await old.prepare({ length: 1000, bayOpening: 37 });
    // Captured independently on 67ee8cd before extracting the shared end
    // caps, shoulder wall and observation-head construction helpers.
    const original = [
      "bdeb89f32d6ff3e19b7ed17c996b97d8065b644278b153d8f642c4d5f8bfa477",
      "55005fa55513fb238b53a12685921498820ee0fc7e5ac948b91d4b9625128138",
      "dd1dd835bb8439d97bf9274a4d02733c897a7e7a09af73d79f933459f457bb8a",
    ];
    for (const [lod, digest] of original.entries())
      expect(geometryDigest(await old.build(recipe, lod))).toBe(digest);
    expect(() => decodeVenatorRefitRecipe(recipe)).toThrow();
    await expect(old.prepare({ includeInteriors: true })).rejects.toMatchObject({
      code: "InvalidRequirement",
    });
  });

  it("reads the centre stripe, ten transverse fin markings and two true recessed pockets from triangles", async () => {
    const { prepare, build } = await refit();
    for (const ventralRecess of [4, 13.25]) {
      const recipe = await prepare({ length: 1000, ventralRecess });
      for (const level of [0, 1, 2]) {
        const d = draws(recipe, await build(recipe, level));
        const fromBelow = (x: number, z: number) => axisHit(d, x, z, 1, -1);
        for (const z of [25, 91, 160, 273, 335, 421, 487]) {
          expect(fromBelow(2, z)?.appearance).toBe("star-wars:vnt-republic");
          expect(fromBelow(14, z)?.appearance === "star-wars:vnt-republic").toBe(
            z === 160 || z === 335,
          );
        }
        for (const x of [114, 134, 154, 174, 194])
          for (const s of [-1, 1])
            for (const z of [-294, -275])
              expect(fromBelow(s * x, z)?.appearance).toBe("star-wars:vnt-republic");
        const dock = fromBelow(0, -30),
          service = fromBelow(0, -265);
        expect(dock?.part).toBe("dockCeiling");
        expect(dock?.height).toBeCloseTo(-36.12 + ventralRecess, 3);
        expect(service?.part).toBe("serviceTrench");
        expect(service?.height).toBeCloseTo(-37.84 + ventralRecess, 3);
        expect(fromBelow(2, -92)?.part).toBe("keel");
        const port = recipe.construction.attachments.find((a) => a.id === "dock");
        expect(port?.pose.position[1]).toBeCloseTo(Number(dock?.height), 3);
        expect(enclosing(recipe, [0, -36.7, -30])).toEqual([]);
      }
    }
  });

  it("keeps each translated leaf and its contact at the same exact lateral stop even on the tapered nose", async () => {
    const { prepare, build } = await refit();
    for (const bayOpening of [0, 36.25, 100]) {
      const recipe = await prepare({ length: 1000, bayOpening, includeInteriors: true });
      const edge = bayOpening * 0.2;
      for (const c of recipe.construction.colliders) {
        if (!c.part.endsWith("Leaf") || c.response !== "solid" || c.shape.kind !== "box") continue;
        expect(Math.abs(c.pose.position[0]) - c.shape.size[0] / 2).toBeCloseTo(edge, 6);
      }
      for (const level of [0, 1, 2]) {
        const d = draws(recipe, await build(recipe, level));
        for (const z of [18.6, 155.7, 250.3, 417.3])
          for (const s of [-1, 1]) {
            const hit = dorsalHit(d, s * (edge + 0.22), z);
            expect(hit?.part).toBe(s < 0 ? "portLeaf" : "starboardLeaf");
            if (!bayOpening) continue;
            const inner = dorsalHit(d, s * (edge - 0.06), z);
            if (level < 2) expect(inner?.height).toBeLessThan(-9.24);
            else expect(inner?.height).toBeCloseTo(-9, 3);
          }
      }
    }
  });

  it("continues the aft fin plane across the bay and seats rigid fittings on both shoulders", async () => {
    const { prepare, build } = await refit();
    const p = await prepare({ length: 1000 });
    for (const level of [0, 1, 2]) {
      const d = draws(p, await build(p, level));
      for (const sign of [-1, 1] as const) {
        const side = sign < 0 ? "port" : "starboard";
        const skin = d.filter(({ part }) => part === side + "Wing");
        // Probe the actual triangles, not the loft function. Flanking panels
        // keep the 32:157 fall even when the available width drops to 35 m.
        for (const z of [-265, -215, -158, -130, -95]) {
          const hit = dorsalHit(skin, sign * 99, z);
          expect(Math.abs(Number(hit?.height) - (44 - (28 * 32) / 157))).toBeLessThan(1);
        }
        const band = d.filter(({ part }) => part === side + "ServiceBank");
        const overhead = axisHit(band, 28, -120, 0, sign);
        expect(sign * Number(overhead?.height)).toBeGreaterThanOrEqual(115);
        expect(sign * Number(overhead?.height)).toBeLessThan(119);
        expect(axisHit(band, 10.93, -120, 0, sign)).toBeUndefined();
        expect(sign * Number(axisHit(band, -6, -120, 0, sign)?.height)).toBeGreaterThanOrEqual(115);
        // The upper rail rises, not the lower lip. At the aft corner it
        // must return to its normal thin edge.
        expect(axisHit(band, -11, -120, 0, sign)).toBeUndefined();
        expect(axisHit(band, 13, -283, 0, sign)).toBeUndefined();
        for (const [index, z] of [-237, -173, -109, -45].entries()) {
          const head = dorsalHit(d, sign * 83, z);
          expect(head?.part).toBe(side + "Turret" + String(index + 1));
          expect(head?.height).toBeCloseTo(level === 2 ? 61 : level === 1 ? 62.4 : 62.48, 3);
          expect(axisHit(d, 44.2, z + 32, 0, sign)?.part).toBe(side + "Light" + String(index + 1));
        }
      }
    }
  });

  it("keeps the auxiliary mouth and visor unobstructed only on fitted near and mid shells", async () => {
    const { prepare, build } = await refit();
    for (const includeInteriors of [true, false]) {
      const p = await prepare({ length: 1000, includeInteriors });
      expect(p.construction.attachments).toHaveLength(includeInteriors ? 4 : 1);
      if (includeInteriors) {
        for (const point of [
          [24, 162, -151],
          [78, 3, -114],
          [110, 8, -99],
          [0, -2, 400],
        ] as const)
          expect(enclosing(p, point)).toEqual([]);
      }
      for (const level of [0, 1, 2]) {
        const d = draws(p, await build(p, level));
        const fitted = includeInteriors && level !== 2;
        for (const z of [-142, -120, -96]) {
          const side = axisHit(d, 13.13, z, 0, 1, 118);
          expect(Number(side?.height) < 41).toBe(fitted);
          // The port reveal stays empty even with the starboard room fitted.
          // Trace to the framed back wall, not a grille at the entrance.
          const port = axisHit(d, 13.13, z, 0, -1, -118);
          expect(port?.part).toBe("portWaistFrame");
          expect(port?.height).toBeCloseTo(level === 2 ? -93 : -93.1, 3);
        }
        for (const x of [14.1, 24.4, 33.8]) {
          const glass = axisHit(d, x, 162.5, 2, 1, -144);
          expect(Number(glass?.height) < -168).toBe(fitted);
          expect(axisHit(d, -x, 162.5, 2, 1, -144)?.part).toBe("portVisor");
        }
      }
    }
  });

  it("tracks drawing datums under independent beam, height and length scaling with cold deterministic replay", async () => {
    const { prepare, build } = await refit();
    for (const [length, beam, bridgeHeight] of [
      [850, 90, 115],
      [1218.4, 102, 87.5],
      [1450, 110, 85],
    ] as const) {
      const p = await prepare(
        {
          length,
          beam,
          bridgeHeight,
          includeInteriors: true,
          panelDensity: 100,
          runningLights: false,
          doorRibs: 48,
          bayOpening: 83.625,
          keelMarkings: length !== 850,
        },
        914,
      );
      const s = length / 1000,
        sx = (s * beam) / 100;
      const point = (id: string) =>
        p.construction.attachments.find((a) => a.id === id)?.pose.position;
      expect(point("mainMount")).toEqual([0, -9 * s, 218 * s]);
      expect(point("aftMount")?.[0]).toBeCloseTo(78 * sx, 8);
      // The unchanged 18 m opening is centred between the lower (-14)
      // and raised upper (+35.866...) edges, not on the old Y=0 plane.
      const midY = (44 - 1 - (35 * 32) / 157 - 14) / 2;
      expect(point("aftMount")?.[1]).toBeCloseTo((midY - 9) * s, 8);
      expect(enclosing(p, [78 * sx, (midY - 10) * s, -119 * s])).toEqual(["starboardWing"]);
      expect(enclosing(p, [78 * sx, (midY + 8.8) * s, -119 * s])).toEqual([]);
      expect(enclosing(p, [78 * sx, (midY + 10) * s, -119 * s])).toEqual(["starboardWing"]);
      expect(point("bridgeMount")?.[1]).toBeCloseTo((44 + (116.4 * bridgeHeight) / 100) * s, 8);
      let last = 50000;
      for (const level of [0, 1, 2]) {
        const built = await build(p, level);
        const count = triangleCount(built);
        expect(count).toBeLessThan(last);
        last = count;
        const d = draws(p, built);
        for (const sign of [-1, 1] as const) {
          // The hinge in outline at -20 is NOT a hinge in the skin. Check
          // the real top sheet on both sides of it, not the loft function.
          const wing = d.filter((r) => r.part === (sign > 0 ? "starboardWing" : "portWing"));
          const grade = (2 + (30 * 32) / 157) / 99;
          for (const z of [-66, -36, -21, -19, -3, 13]) {
            for (const x of [98, 118]) {
              const top = dorsalHit(wing, x * sign * sx, z * s);
              const y = 44 - ((x - 71) * 32) / 157 - grade * (z + 81);
              expect(Math.abs(Number(top?.height) / s - y)).toBeLessThan(0.56);
            }
          }
        }
        // Fleet silhouettes retain each drum, but neither of its two fine
        // moving trim members. Check both the contract and actual triangles.
        const expected = new Set(
          p.construction.parts
            .filter(
              (v) => level < 2 || (v.id !== "engines" && !/Turret[1-4](Tilt|Slide)$/u.test(v.id)),
            )
            .map((v) => v.id),
        );
        expect(new Set(p.construction.lods[level]?.exactParts)).toEqual(expected);
        expect(new Set(d.map((r) => r.part))).toEqual(expected);
        expect(d.some((r) => r.appearance === "star-wars:vnt-window")).toBe(false);
        expect(geometryDigest(await build(structuredClone(p), level))).toBe(geometryDigest(built));
      }
    }
  });

  it("rejects invalid pins, stopped budgets, stale recipes and impossible detail levels", async () => {
    const { prepare, operation, input, control } = await refit();
    for (const params of [
      { includeInteriors: 1 },
      { keelMarkings: null },
      { bayOpening: 101 },
      { doorRibs: 5 },
      { doorRibs: 7.1 },
      { ventralRecess: 14.4 },
      { unknown: true },
    ]) {
      await expect(prepare(params)).rejects.toMatchObject({ code: "InvalidRequirement" });
    }
    const recipe = await prepare({});
    const decoded = decodeVenatorRefitRecipe(recipe);
    expect(() =>
      decodeVenatorRefitRecipe({
        ...decoded,
        parameters: { ...decoded.parameters, design: "star-wars:venator-v1" },
      } as PreparedAsset),
    ).toThrow();
    for (const level of [0, 3]) {
      const result = await operation.build(
        { prepared: recipe, level, budget: { ...budget, work: 0 }, token: input.token },
        control,
      );
      expect(result).toEqual({
        kind: "Unknown",
        reason: level === 3 ? "Unsupported" : "BudgetExceeded",
      });
    }
  });
});
