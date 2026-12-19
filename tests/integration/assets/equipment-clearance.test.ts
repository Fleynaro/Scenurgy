import { describe, expect, it } from "vitest";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { WearableMesh, type GalleryModel, type WearableProvider } from "@scenurgy/asset-sdk";
import { buildEquipmentBody } from "@scenurgy/characters-deprecated-pack/equipment";
import city from "@scenurgy/wardrobe-deprecated-pack/wearables";
import patrol from "@scenurgy/star-wars-pack/wearables";

/** @param key - Independently installed item. @returns Resolved public offer. */
function offer(key: string) {
  const p = [...city, ...patrol].find((o) => o.id === key);
  if (!p) throw Error("Missing fixture " + key);
  return p;
}
const bag = offer("wardrobe.backpack"),
  shell = offer("star-wars.patrol.cuirass");
const pair = [{ provider: bag.id }, { provider: shell.id }];

/** @param model - Final composed model, not fit queries or reported extents.
 * @returns Exact bind-space Z intervals on triangle owners after batching. */
function bounds(model: GalleryModel) {
  const ranges = new Map<string, { lo: number; hi: number }>();
  for (const m of model.meshes) {
    for (const s of m.surfaces ?? [{ part: m.part, firstIndex: 0, indexCount: m.indices.length }]) {
      const range = ranges.get(s.part) ?? { lo: Infinity, hi: -Infinity };
      for (let j = s.firstIndex; j < s.firstIndex + s.indexCount; j++) {
        const z = m.positions[3 * (m.indices[j] ?? NaN) + 2] ?? NaN;
        range.lo = Math.min(range.lo, z);
        range.hi = Math.max(range.hi, z);
      }
      ranges.set(s.part, range);
    }
  }
  return ranges;
}

describe("independent rigid mounting", () => {
  for (const lod of ["near", "mid", "far"] as const)
    it("refits on measured plate and dorsal relief at " + lod, async () => {
      for (const hybrid of [false, true]) {
        const body = hybrid
          ? await buildEquipmentBody("species", { lod, saurian: 0.35, lynx: 0.3, reef: 0.35 })
          : await buildEquipmentBody("human", { lod });
        const actual = bounds(composeOutfit(body, [bag, shell], pair));
        const rear = Math.min(
          ...Array.from(actual, ([name, r]) => (name.startsWith(shell.id + "/") ? r.lo : Infinity)),
        );
        expect(Number.isFinite(rear)).toBe(true);
        expect(actual.has(shell.id + (hybrid ? "/fin.fairing" : "/backplate"))).toBe(true);
        expect(actual.has(bag.id + "/hold")).toBe(true);
        expect(actual.has(bag.id + "/left.yoke")).toBe(true);
        for (const [name, r] of actual) {
          if (!name.startsWith(bag.id + "/") || name === bag.id + "/carrier.pad") continue;
          // Both rigid luggage and every strap clear the actual plate.
          const tape = name.endsWith(".yoke") || name.endsWith(".return");
          expect(rear - r.hi, name).toBeGreaterThanOrEqual(tape ? 0 : 0.002);
        }
        const seat = actual.get(bag.id + "/carrier.pad");
        expect((seat?.hi ?? NaN) - rear).toBeCloseTo(0.00075, 6);
        expect(seat?.lo).toBeLessThan(rear);

        // Removing the plate restores regular shoulder webbing. No vanishing
        // fins: the hard load stays behind their independently measured range.
        const bare = bounds(composeOutfit(body, [bag], [{ provider: bag.id }]));
        expect(bare.has(bag.id + "/carrier.pad")).toBe(false);
        expect(bare.has(bag.id + "/left.strap.1")).toBe(true);
        const skin = body.target.bodyRegions.find((r) => r.id === (hybrid ? "dorsalFin" : "chest"));
        expect(
          (skin?.bounds?.[2] ?? NaN) - (bare.get(bag.id + "/hold")?.hi ?? NaN),
        ).toBeGreaterThanOrEqual(0.002);
      }
    });

  it("rejects enclosed solid ranges even without triangle crossings; permits optical detail", async () => {
    const body = await buildEquipmentBody("human", { lod: "far" });
    // Different IDs and +X axis: no dependency on the original provider
    // names, materials, order or the rear-facing stock setup.
    const fixture = (host: boolean, embedded: boolean): WearableProvider => {
      const id = host ? "test.support" : "test.load";
      return {
        ...(host ? shell : bag),
        id,
        provider: id,
        occupied: {
          region: "chest",
          required: ["mass"],
          roles: { paint: "detail" },
          ...(host ? {} : { mount: { axis: 0 as const, sign: 1 as const } }),
        },
        build(ctx) {
          const mesh = new WearableMesh(ctx.body.level);
          const stock = { material: "test", roughness: 0.4, color: [0.5, 0.5, 0.5] as const };
          const edge = host || embedded ? 0 : (ctx.mount?.plane ?? NaN) + 0.04;
          const w = host ? 0.6 : 0.02;
          mesh.panel("mass", stock, ctx.joint("chest"), [edge, 1.25, 0], [w, w, w]);
          if (!host)
            mesh.panel("paint", stock, ctx.joint("chest"), [0, 1.25, 0], [0.01, 0.01, 0.01]);
          return mesh.build();
        },
      };
    };
    const host = fixture(true, false),
      good = fixture(false, false),
      bad = fixture(false, true);
    const pins = [host, good].map((p) => ({ provider: p.id }));
    expect(() => composeOutfit(body, [host, bad], pins)).toThrow(/clearance violation.*mass/iu);
    expect(bounds(composeOutfit(body, [host, good], pins)).has("test.load/paint")).toBe(true);
    expect(() =>
      composeOutfit(
        body,
        [{ ...host, occupied: { region: "chest", required: ["absent"] } }, good],
        pins,
      ),
    ).toThrow(/missing rigid evidence/iu);

    // Stay below the 500k triangle render cap, yet force a repeated host
    // surface to exhaust the independent directional-query budget.
    const excessive: WearableProvider = {
      ...host,
      build(ctx) {
        return host.build(ctx).map((draw) => {
          const indices = new Uint32Array(384000);
          for (let i = 0; i < indices.length; i++)
            indices[i] = draw.indices[i % draw.indices.length] ?? 0;
          return {
            ...draw,
            indices,
            surfaces: (draw.surfaces ?? []).map((s) => ({ ...s, indexCount: indices.length })),
          };
        });
      },
    };
    expect(() => composeOutfit(body, [excessive, good], pins)).toThrow(
      /rigid mount index budget/iu,
    );
  });
});
