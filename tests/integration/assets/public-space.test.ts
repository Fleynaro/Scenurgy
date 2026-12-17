import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { canonicalHash, parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import {
  hashAssetRecipe,
  validateBuiltAsset,
  validatePreparedAsset,
  type GalleryBuilder,
  type GalleryModel,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { publicSpace, publicSpaceManifest } from "@scenurgy/public-space-pack";
import { checkedValues, discover, measure } from "../../../apps/client/gallery/catalog";

/** Real public Models discovery. Only the target pack is loaded in this local matrix. */
const modules = import.meta.glob<{ default: readonly GalleryBuilder[] }>(
  "../../../asset-packs/public-space/gallery.ts",
);
const { builders, catalog } = await discover(modules);
const cases: Record<string, GalleryValues> = {
  sandpit: { width: 2.41, depth: 2.18, ledge: .22, paired: false, planks: 3 },
  "play-slide": { width: .60, deck: .85, run: 2.25, rungs: 5, rail: .52 },
  carousel: { stations: 7, radius: 4.94, coaches: 3, headroom: 2.88, stroke: 0.34, bays: 13 },
  "observation-wheel": { cabins: 13, radius: 19.1, laced: false, web: 1.07, drop: 0.48, mullions: 9 },
  "ride-entry": { lane: 1.26, length: 7.7, mirror: true, steps: 5, rail: 1.22, lower: false },
  fountain: {
    radius: 2.31,
    jets: 5,
    tiers: 3,
    rings: 9,
    fill: 0.21,
    luminous: true,
    shell: "metal",
    centre: "stone",
  },
  statue: {
    round: false,
    steps: 5,
    gesture: 0.47,
    reading: true,
    stature: 2.27,
    cloak: false,
    dedication: false,
  },
  memorial: { round: true, turned: false, width: 2.32, steps: 6, flutes: 7, bands: 4, tip: 0.13 },
  pergola: { bays: 4, laths: 9, arch: 0.44, rafters: 18, brace: 0.19, roofing: "metal", screen: 7 },
  "street-clock": {
    hours: 11,
    minutes: 58,
    radius: 0.81,
    turned: false,
    post: 0.12,
    ticks: 3,
    glow: true,
  },
  swing: { seats: 4, planks: 6, stagger: true, swing: -31, seatStock: "timber", back: 0.37 },
  "climbing-frame": { tiers: 5, sides: 13, twist: -0.19, taper: 0.44, spokes: false, radius: 1.78 },
  "sports-goal": {
    width: 4.7,
    height: 1.51,
    columns: 31,
    rows: 18,
    chambers: 9,
    roof: false,
    round: false,
  },
  "basketball-hoop": {
    glazing: "timber",
    rake: -0.37,
    radius: 0.195,
    cords: 15,
    twist: 39,
    brace: false,
  },
};
/** @param id - Public builder key. @param patch - Independent edits through the actual worker codec. */
async function build(id: string, patch: GalleryValues = {}) {
  const b = builders.get("public-space/" + id),
    first = b?.presets[0];
  if (!b || !first) throw Error("Missing builder " + id + ": " + catalog.warnings.join(", "));
  return await b.build(checkedValues(b, { ...first.values, ...patch }));
}
/** @param model - Actual emitted batch buffers. Independent accounting of
 * coverage and bytes also verifies no mesh split per individual thread or bolt. */
function audit(model: GalleryModel) {
  const digest = createHash("sha256"),
    parts = new Set<string>(),
    finishes = new Set<string>();
  let bytes = 0;
  for (const { positions, normals, indices, surfaces, part, material } of model.meshes) {
    if (!normals || normals.length !== positions.length || finishes.has(material))
      throw Error("Wrong batch");
    finishes.add(material);
    digest.update(positions).update(normals).update(indices);
    bytes += positions.byteLength + normals.byteLength + indices.byteLength;
    let offset = 0;
    for (const item of surfaces ?? [
      { firstIndex: 0, indexCount: indices.length, slot: part, part },
    ]) {
      if (
        item.part !== item.slot ||
        parts.has(item.part) ||
        item.firstIndex !== offset ||
        item.indexCount % 3 ||
        !item.indexCount
      )
        throw Error("Unbound range");
      offset += item.indexCount;
      parts.add(item.part);
    }
    if (offset !== indices.length) throw Error("Unclaimed surface");
  }
  return { bytes, parts, hash: digest.digest("hex"), triangles: measure(model).triangles };
}
it("discovers exactly the installed standalone fixture families without a scene entry", () => {
  expect(catalog.warnings).toEqual([]);
  expect([...builders.keys()].sort()).toEqual(
    Object.keys(cases)
      .map((id) => "public-space/" + id)
      .sort(),
  );
});
for (const [id, edits] of Object.entries(cases))
  it(
    "checks examples, unseen combinations, extremes and leases of " + id,
    async () => {
      const card = builders.get("public-space/" + id);
      if (!card) throw Error("Missing " + id);
      const extremes = [0, 1].map((bit) =>
        Object.fromEntries(
          card.fields.map((f, i) => {
            const upper = (i + bit) % 2 === 0;
            return [
              f.key,
              f.kind === "range"
                ? upper
                  ? f.max
                  : f.min
                : f.kind === "toggle"
                  ? upper
                  : (card.presets[0]?.values[f.key] ?? ""),
            ];
          }),
        ),
      );
      const shapes = new Set<string>();
      for (const [index, values] of [
        ...card.presets.map((p) => p.values),
        edits,
        ...extremes,
      ].entries()) {
        let previous: ReturnType<typeof audit> | undefined;
        let facts: GalleryModel["facts"];
        for (const lod of ["near", "mid", "far"]) {
          const model = await build(id, { ...values, lod }),
            m = audit(model);
          expect(m.triangles).toBeGreaterThan(0);
          expect(m.triangles).toBeLessThanOrEqual(50000);
          expect(m.bytes).toBeLessThan(8 * 1024 * 1024);
          expect(model.meshes.length).toBeLessThanOrEqual(8);
          if (previous) {
            expect(m.triangles).toBeLessThan(previous.triangles);
            expect(m.bytes).toBeLessThan(previous.bytes);
            expect([...m.parts].filter((key) => !previous?.parts.has(key))).toEqual([]);
            for (const prop of ["Supports", "Parts", "Colliders", "Attachments"])
              expect(model.facts?.[prop]).toBe(facts?.[prop]);
          } else {
            if (index <= card.presets.length) shapes.add(m.hash);
            facts = model.facts;
            if (index === card.presets.length)
              expect(audit(await build(id, edits)).hash).toBe(m.hash);
          }
          previous = m;
        }
      }
      expect(shapes.size).toBe(card.presets.length + 1);
      for (const invalid of [
        { style: "retro" },
        { wear: NaN },
        { polish: 0.001 },
        { lod: "auto" },
        { metal: -1 },
      ])
        await expect(build(id, invalid)).rejects.toThrow();
    },
    30000,
  );

/** @param model - Actual displayed triangles. @param x - X sample.
 * @param y - Y for the front view, Z for the top view. @param top - Sample downward.
 * @returns Nearest labelled surface using orthographic barycentric intersection.
 * This deliberately ignores prepared colliders and catalog labels. */
function pick(model: GalleryModel, x: number, y: number, top = false) {
  let depth = -Infinity,
    result = "";
  for (const mesh of model.meshes) {
    const at = (i: number, k: number) => mesh.positions[3 * (mesh.indices[i] ?? NaN) + k] ?? NaN;
    const up = top ? 2 : 1,
      view = top ? 1 : 2;
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const ax = at(i, 0),
        ay = at(i, up),
        u = at(i + 1, 0) - ax,
        v = at(i + 1, up) - ay,
        w = at(i + 2, 0) - ax,
        t = at(i + 2, up) - ay;
      const d = u * t - v * w;
      if (Math.abs(d) < 1e-12) continue;
      const s = ((x - ax) * t - (y - ay) * w) / d,
        q = (u * (y - ay) - v * (x - ax)) / d;
      if (s < 0 || q < 0 || s + q > 1) continue;
      const z = (1 - s - q) * at(i, view) + s * at(i + 1, view) + q * at(i + 2, view);
      if (z > depth) {
        depth = z;
        result =
          mesh.surfaces?.find((r) => r.firstIndex <= i && i < r.firstIndex + r.indexCount)?.part ??
          mesh.part;
      }
    }
  }
  return result;
}
it("probes actual open rings, dry pools and unobstructed goal apertures from two axes", async () => {
  for (const lod of ["near", "mid", "far"]) {
    const hoop = await build("basketball-hoop", {
      lod,
      cords: 0,
      reach: 1,
      gap: 0.1,
      radius: 0.25,
      tube: 0.03,
    });
    expect(pick(hoop, 0.001, 1.38, true)).toBe("");
    expect(pick(hoop, 0.265, 1.38, true)).toBe("rim.ring");
    const p = { lod, tiers: 0, jets: 0, rings: 0, radius: 2 };
    expect(pick(await build("fountain", { ...p, fill: 0 }), 1, 0.013, true)).toBe(
      "basin.foundation",
    );
    expect(pick(await build("fountain", p), 1, 0.013, true)).toBe("basin.water");
    const goal = await build("sports-goal", {
      lod,
      net: false,
      width: 4,
      height: 2,
      gauge: 0.05,
      markings: 0,
    });
    expect(pick(goal, 0.01, 1.1)).toBe("");
    expect(pick(goal, 2.05, 1)).toBe("upright1.leg");
    expect(pick(goal, 0.012, 2.05)).toBe("frame.crossbar");
  }
});
it("distinguishes removed physical features, reduced visibility and a colour-only edit", async () => {
  const open = await build("street-clock", { twin: false });
  expect([...audit(open).parts].some((p) => p.startsWith("rear."))).toBe(false);
  expect(pick(open, 0.23, 2.89)).toBe("front.dial");
  const dry = await build("fountain", { fill: 0 });
  expect([...audit(dry).parts].some((p) => p.endsWith(".stream"))).toBe(false);
  const unpainted = await build("swing"),
    custom = await build("swing", { pad: 0x17ff04, wear: 0.71 });
  expect(audit(custom).hash).toBe(audit(unpainted).hash);
  expect(custom.meshes.find((m) => m.material.endsWith(".pad"))?.color).not.toEqual(
    unpainted.meshes.find((m) => m.material.endsWith(".pad"))?.color,
  );
});
it("checks sparse SDK requests, measured budgets, malformed replay, cancellation and role bindings", async () => {
  const digest = await canonicalHash(publicSpaceManifest),
    symbols = new Set(publicSpaceManifest.symbols.map((s) => s.id));
  const providers = publicSpace.current.link({
    namespace: publicSpaceManifest.namespace,
    version: publicSpaceManifest.version,
    digest,
  });
  const controller = new AbortController(),
    control = { signal: controller.signal },
    frame = parseDurableId("fixture:test", ""),
    job = parseLocalId("job", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    branch: job,
    job,
    revision: 1,
    writerEpoch: 1,
  };
  const budget = { bytes: 8388608, work: 128, triangles: 50000 };
  for (const item of providers) {
    const op = item.open();
    const p = await op.prepare(
      {
        params: { wear: 0.31 },
        catalog: digest,
        dependencyFingerprint: digest,
        feature: item.id,
        token,
        frame,
        reads: [],
        scope: { min: [-16, -16, -16], max: [16, 16, 16] },
        seed: parseWorldSeed(9),
        budget,
      },
      control,
    );
    if (p.kind !== "Witness") throw Error("Expected fixture");
    const prepared = validatePreparedAsset(p.value),
      c = prepared.construction;
    expect(c.supports.length).toBeGreaterThan(0);
    expect(c.attachments.length).toBeGreaterThan(0);
    expect(c.colliders.length).toBeGreaterThan(0);
    if (
      c.parts.some((p) => !symbols.has(p.type)) ||
      c.slots.some((s) => !symbols.has(s.appearance) || !symbols.has(s.substance))
    )
      throw Error("Undeclared symbol");
    for (const level of [0, 1, 2]) {
      const m = await op.build(
        { prepared: structuredClone(prepared), level, token, budget },
        control,
      );
      if (m.kind !== "Witness") throw Error("Expected geometry");
      const measured = validateBuiltAsset(prepared, m.value);
      expect(measured.triangles).toBe(c.lods[level]?.maxTriangles);
    }
    const request = { prepared, token, budget, level: 0 };
    expect(await op.build({ ...request, budget: { ...budget, triangles: 1 } }, control)).toEqual({
      kind: "Unknown",
      reason: "BudgetExceeded",
    });
    expect(await op.build({ ...request, level: 4 }, control)).toEqual({
      kind: "Unknown",
      reason: "Unsupported",
    });
    const corrupt = { ...prepared, construction: { ...c, colliders: [] } };
    const { digest: old, ...record } = corrupt;
    const altered = await hashAssetRecipe(record);
    expect(altered).not.toBe(old);
    await expect(
      op.build({ ...request, prepared: { ...corrupt, digest: altered } }, control),
    ).rejects.toThrow();
    await expect(op.build(request, { signal: AbortSignal.abort() })).rejects.toThrow();
  }
}, 20000);

it("seats both pitched rafter wings on real structure and leaves a flat roof pad-free", async () => {
  for (const lod of ["near", "mid", "far"]) {
    const p = {
      lod,
      bays: 1,
      span: 2,
      post: 0.14,
      height: 2.6,
      beam: 0.2,
      arch: 1,
      eaves: 0.75,
      rafters: 5,
      laths: 0,
      trimEnds: false,
    };
    // At the outermost support the chord rises by pitch × overhang.
    // A bare rafter previously hovered over a gap at both ends.
    const model = await build("pergola", p);
    for (const side of [-1, 1]) {
      const x = side * (1 + 0.001);
      expect(pick(model, x, 2.79)).toBe("roof.beam." + String(side));
      expect(pick(model, x, 2.8 + (0.75 / 1.75) * 0.51)).toBe("rafter4.bearing." + String(side));
      expect(pick(model, x, 2.8 + 0.75 / 1.75 + 0.062)).toBe("rafter4.wing." + String(side));
    }
    expect(
      [...audit(await build("pergola", { ...p, arch: 0 })).parts].some((p) =>
        p.includes(".bearing."),
      ),
    ).toBe(false);
  }
});
it("keeps the requested extra lift effective even on a tall multi-tier fountain", async () => {
  const p = { rise: 2.92, tiers: 3, fill: 0.45 };
  expect(audit(await build("fountain", { ...p, arc: 0.25 })).hash).not.toBe(
    audit(await build("fountain", { ...p, arc: 0.55 })).hash,
  );
});

it("actually covers the sand bed and chute with their own surfaces at each LOD", async () => {
  for (const lod of ["near", "mid", "far"]) {
    const bed = await build("sandpit", {lod});
    expect(pick(bed, 0, 0, true)).toBe("bed.sand");
    expect(pick(bed, 0, -.84, true)).toBe("perch-1.board");
    const slide = await build("play-slide", {lod});
    for (const z of [-1.25, -.94, -.70, -.39, -.13, .14, .31])
      for (const x of [-.20, 0, .20])
        expect(pick(slide, x, z, true)).toMatch(/^chute[.]panel/);
  }
});
