import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  applyPose,
  canonicalAssetRecipe,
  hashAssetRecipe,
  validateBuiltAsset,
  validatePreparedAsset,
  type GalleryModel,
  type GalleryValues,
  type PreparedAsset,
} from "@scenurgy/asset-sdk";
import { canonicalHash, parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import { transitFixtures, transitManifest } from "@scenurgy/transit-fixtures-pack";
import cards from "@scenurgy/transit-fixtures-pack/gallery";

/** @param id - Public slug. @param edits - Held-out assignments.
 * @returns Measured real Models projection, never a substitute mesh. */
async function show(id: string, edits: GalleryValues = {}) {
  const c = cards.find((c) => c.id === id),
    base = c?.presets[0];
  if (!c || !base) throw Error("Unknown transit fixture");
  return await c.build({ ...base.values, ...edits });
}
/** @param m - Generated meshes. @returns Independently counted outputs,
 * surface identities and a fingerprint of all positions, indices and normals. */
function measure(m: GalleryModel) {
  const digest = createHash("sha256"),
    ids = new Set<string>(),
    finishes = new Set<string>();
  let triangles = 0,
    bytes = 0;
  for (const mesh of m.meshes) {
    const { positions, normals, indices, material } = mesh;
    if (!normals || positions.length !== normals.length || finishes.has(material))
      throw Error("Invalid batching");
    finishes.add(material);
    digest.update(positions).update(normals).update(indices);
    triangles += indices.length / 3;
    bytes += positions.byteLength + normals.byteLength + indices.byteLength;
    let first = 0;
    for (const r of mesh.surfaces ?? [
      { firstIndex: 0, indexCount: indices.length, part: mesh.part, slot: mesh.part },
    ]) {
      if (
        r.firstIndex !== first ||
        r.indexCount <= 0 ||
        r.indexCount % 3 ||
        ids.has(r.part) ||
        r.part !== r.slot
      )
        throw Error("Bad visible owner " + r.part);
      ids.add(r.part);
      first += r.indexCount;
    }
    if (first !== indices.length) throw Error("Unowned geometry");
  }
  return { triangles, bytes, ids, hash: digest.digest("hex") };
}
/** @param m - Real draws. @param u - Screen coordinate. @param v - Screen
 * height. @param order - Horizontal, vertical and eye axes respectively.
 * @returns Closest triangle owner along the ray (even if transmissive).
 * Independent of provider poses, parametric equations and proxy boxes. */
function ray(
  m: GalleryModel,
  u: number,
  v: number,
  order: readonly [number, number, number] = [0, 1, 2],
) {
  let closest = -Infinity,
    id = "";
  for (const mesh of m.meshes) {
    const read = (k: number, axis: 0 | 1 | 2) =>
      mesh.positions[3 * (mesh.indices[k] ?? NaN) + order[axis]] ?? NaN;
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const a = read(i, 0),
        b = read(i, 1),
        x = read(i + 1, 0) - a,
        y = read(i + 1, 1) - b,
        r = read(i + 2, 0) - a,
        s = read(i + 2, 1) - b;
      const determinant = x * s - y * r;
      if (Math.abs(determinant) < 1e-12) continue;
      const l = ((u - a) * s - (v - b) * r) / determinant,
        t = ((v - b) * x - (u - a) * y) / determinant;
      if (l < 0 || t < 0 || l + t > 1) continue;
      const depth = read(i, 2) * (1 - l - t) + read(i + 1, 2) * l + read(i + 2, 2) * t;
      if (depth > closest) {
        closest = depth;
        id =
          mesh.surfaces?.find((r) => i >= r.firstIndex && i < r.firstIndex + r.indexCount)?.part ??
          mesh.part;
      }
    }
  }
  return id;
}
for (const c of cards)
  it(
    "validates " + c.id + " presets, unseen shapes, bounded LOD and replay",
    async () => {
      const base = c.presets[0];
      if (!base) throw Error("Missing default fixture");
      const hashes = new Set<string>();
      // All-min, all-max and staggered endpoints combine independent choices;
      // no geometry implementation sees a case name or preset ordinal.
      const edges = [0, 1, 2, 3].map((k) =>
        Object.fromEntries(
          c.fields.map((f, i) => {
            const high = k < 2 ? k === 1 : (i + k) % 2 === 0;
            return [
              f.key,
              f.kind === "range"
                ? high
                  ? f.max
                  : f.min
                : f.kind === "toggle"
                  ? high
                  : f.kind === "select" && high
                    ? (f.options.at(-1)?.value ?? "")
                    : (base.values[f.key] ?? ""),
            ];
          }),
        ),
      );
      for (const [i, p] of [...c.presets.map((p) => p.values), ...edges].entries()) {
        let before: ReturnType<typeof measure> | undefined, facts: GalleryModel["facts"];
        for (const lod of ["near", "mid", "far"]) {
          const model = await c.build({ ...p, lod }),
            actual = measure(model);
          expect(actual.triangles).toBeGreaterThan(0);
          expect(actual.triangles).toBeLessThanOrEqual(50000);
          expect(actual.bytes).toBeLessThan(8 * 1024 * 1024);
          expect(model.meshes.length).toBeLessThanOrEqual(9);
          if (!c.geometryQuality || !c.buildGeometry) throw Error("Missing fixture tooling");
          if (lod === "near") {
            let previous = 0;
            for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
              const variant = await c.buildGeometry({ ...p, lod }, { geometryQuality }),
                stats = measure(variant);
              expect(stats.triangles).toBeGreaterThan(previous);
              expect(stats.triangles).toBeLessThan(50000);
              expect(stats.bytes).toBeLessThan(8 * 1024 * 1024);
              expect(variant.meshes.length).toBeLessThanOrEqual(9);
              if (geometryQuality === "standard") expect(stats.hash).toBe(actual.hash);
              for (const id of actual.ids)
                if (!stats.ids.has(id)) throw Error("Lost visible owner " + id);
              for (const key of ["Supports", "Attachments", "Colliders"])
                expect(variant.facts?.[key]).toEqual(model.facts?.[key]);
              expect(variant.lightControls).toEqual(model.lightControls);
              previous = stats.triangles;
            }
          } else if (i === 0) {
            for (const geometryQuality of ["eco", "ultra"] as const)
              expect(measure(await c.buildGeometry({ ...p, lod }, { geometryQuality })).hash).toBe(
                actual.hash,
              );
          }
          if (before) {
            expect(actual.triangles).toBeLessThan(before.triangles);
            expect(actual.bytes).toBeLessThan(before.bytes);
            for (const id of actual.ids)
              if (!before.ids.has(id)) throw Error("Invented coarse owner: " + id);
            for (const key of ["Parts", "Supports", "Attachments", "Colliders"])
              expect(model.facts?.[key]).toEqual(facts?.[key]);
          } else {
            facts = model.facts;
            if (i < c.presets.length) hashes.add(actual.hash);
            if (i === 0) expect(measure(await c.build(base.values)).hash).toBe(actual.hash);
          }
          before = actual;
        }
      }
      expect(hashes.size).toBe(c.presets.length);
      for (const bad of [
        { heading: 0.13 },
        { polish: -1 },
        { wear: NaN },
        { style: "Depot" },
        { lod: "ultra" },
        { alloy: 1e10 },
      ]) {
        await expect(show(c.id, bad)).rejects.toThrow();
      }
    },
    20000,
  );

it("keeps actual openings, closed leaf picks and a central through-bore on all LODs", async () => {
  for (const lod of ["near", "mid", "far"]) {
    expect(ray(await show("stair-hood", { rear: false, lod }), 0.023, 0.83)).toBe("");
    expect(ray(await show("stair-hood", { rear: true, lod }), 0.023, 0.83)).toBe("end.pane.guard");
    expect(ray(await show("platform-screen", { travel: 0, lod }), 0.18, 1.64)).toBe(
      "eastLeaf.pane.window",
    );
    expect(ray(await show("platform-screen", { travel: 1, lod }), 0.18, 1.64)).toBe("");
    expect(ray(await show("fare-gate", { action: 0, lod }), 0.16, 0.46)).toBe("east.paddle.leaf");
    expect(ray(await show("fare-gate", { action: -90, lod }), 0.16, 0.46)).toBe("");
    const fender = await show("dock-fender", {
      diameter: 0.4,
      projection: 0.1,
      flange: 0.25,
      thickness: 0.03,
      lod,
    });
    expect(ray(fender, 0.25, 0.3, [2, 1, 0])).toBe("");
    expect(ray(fender, 0.38, 0.3, [2, 1, 0])).toBe("drum.barrel.sleeve");
    expect(ray(await show("mooring-cleat", { length: 1, lod }), 0.013, 0.14)).toBe("");
  }
});
it("retains separate pick ranges, removes omitted hardware, and exposes true surface material", async () => {
  const machine = await show("ticket-machine", { rows: 2, columns: 5, right: false });
  expect([...measure(machine).ids].filter((v) => v.startsWith("keys"))).toHaveLength(10);
  expect(ray(machine, 0.01, 1.83 * 0.35)).toBe("outlet.slot.paper");
  const noReader = await show("ticket-machine", { rows: 0, card: false, returns: false });
  expect(
    [...measure(noReader).ids].some((id) => id.startsWith("payment.") || id.startsWith("keys")),
  ).toBe(false);
  const plate = await show("platform-edge", {
    rows: 3,
    studs: 11,
    depth: 1.6,
    belt: 0.18,
    length: 3.3,
  });
  expect([...measure(plate).ids].filter((id) => id.includes(".stud."))).toHaveLength(33);
  expect(ray(plate, 0, 0.688, [0, 2, 1])).toBe("tactile1.stud.5");
  expect(ray(await show("wheel-stop", { tiles: 3, length: 1.5 }), 0, 0.092)).toBe(
    "front.reflector.1",
  );
  const clear = await show("fare-gate", { transmission: 0.81 });
  expect(clear.meshes.find((v) => v.material.endsWith(".glass"))?.opacity).toBeCloseTo(0.19);
  expect(
    (await show("fare-gate", { glazed: false })).meshes.some((v) => v.opacity !== undefined),
  ).toBe(false);
});

const frame = parseDurableId("fixtures:test", ""),
  branch = parseLocalId("sample", "");
const token = {
  world: frame,
  timeline: frame,
  session: frame,
  branch,
  job: branch,
  revision: 0,
  writerEpoch: 1,
};
const budget = { work: 128, triangles: 50000, bytes: 8 * 1024 * 1024 };
const control = { signal: new AbortController().signal };
/** @param slug - Unqualified fixture name. @param params - Sparse direct SDK input.
 * @returns Pin and operation plus a sealed physical witness for direct checks. */
async function install(slug: string, params: GalleryValues = {}) {
  const digest = await canonicalHash(transitManifest),
    pin = { namespace: transitManifest.namespace, version: transitManifest.version, digest };
  const provider = transitFixtures.current.link(pin).find((v) => v.id.endsWith("make." + slug));
  if (!provider) throw Error("Absent operation");
  const op = provider.open(),
    prepared = await op.prepare(
      {
        frame,
        seed: parseWorldSeed(77),
        feature: slug,
        reads: [],
        params,
        scope: { min: [-16, -16, -16], max: [16, 16, 16] },
        catalog: digest,
        dependencyFingerprint: digest,
        budget,
        token,
      },
      control,
    );
  if (prepared.kind !== "Witness") throw Error("Expected prepared fixture");
  return { op, prepared: validatePreparedAsset(prepared.value) };
}
it("preserves physical evidence, vocabulary and required interfaces across build and restore", async () => {
  const symbols = new Set(transitManifest.symbols.map((s) => s.id));
  expect(symbols.size).toBe(transitManifest.symbols.length);
  expect(cards).toHaveLength(8);
  for (const card of cards) {
    const { op, prepared } = await install(card.id, { heading: 37 });
    const c = prepared.construction;
    expect(c.colliders.length).toBeGreaterThan(0);
    const used = [
      ...c.parts.map((p) => p.type),
      ...c.slots.flatMap((s) => [s.substance, s.appearance]),
      ...[...c.supports, ...c.attachments].map((p) => p.contract),
    ];
    for (const name of used) if (!symbols.has(name)) throw Error("Undeclared symbol " + name);
    const pre = canonicalAssetRecipe(prepared);
    for (const level of [0, 1, 2]) {
      const restored: PreparedAsset = structuredClone(prepared);
      const r = await op.build({ prepared: restored, level, budget, token }, control);
      if (r.kind !== "Witness") throw Error("Failed fixture materialization");
      const report = validateBuiltAsset(prepared, r.value);
      expect(report.triangles).toEqual(c.lods[level]?.maxTriangles);
      expect(c.lods[level]?.ports).toEqual([...c.supports, ...c.attachments].map((p) => p.id));
      expect(canonicalAssetRecipe(restored)).toBe(pre);
    }
  }
});
it("rotates all splice surfaces together and refuses forged pins, absent effort and aborted jobs", async () => {
  const { op, prepared } = await install("platform-edge", {
    length: 4,
    heading: 90,
    height: 0.61,
    depth: 2,
  });
  const endpoint = prepared.construction.attachments.find((a) => a.id === "port.end");
  if (!endpoint) throw Error("Missing splice");
  const point = applyPose([0, 0, 0], endpoint.pose);
  expect(point[0]).toBeCloseTo(1);
  expect(point[1]).toBeCloseTo(0.61);
  expect(point[2]).toBeCloseTo(-2);
  const request = { prepared, token, budget, level: 0 };
  await expect(op.build({ ...request, level: 4 }, control)).resolves.toEqual({
    kind: "Unknown",
    reason: "Unsupported",
  });
  for (const bad of [{ work: 0 }, { bytes: 1 }, { triangles: 10 }])
    await expect(op.build({ ...request, budget: { ...budget, ...bad } }, control)).resolves.toEqual(
      { kind: "Unknown", reason: "BudgetExceeded" },
    );
  await expect(op.build(request, { signal: AbortSignal.abort() })).rejects.toThrow();
  await expect(
    op.build({ ...request, prepared: { ...prepared, packageDigest: "0".repeat(64) } }, control),
  ).rejects.toThrow();
  // A fresh valid hash must not authorize a physically different assembly.
  const { digest, ...data } = prepared;
  expect(digest).toHaveLength(64);
  const fake = {
    ...data,
    construction: {
      ...data.construction,
      supports: data.construction.supports.map((p) => ({ ...p, loadNewtons: 1 })),
    },
  };
  await expect(
    op.build({ ...request, prepared: { ...fake, digest: await hashAssetRecipe(fake) } }, control),
  ).rejects.toThrow();
});

it("keeps real Near openings and addressable trims without installing omitted controls", async () => {
  async function inspect(id: string, edits: GalleryValues) {
    const card = cards.find((c) => c.id === id);
    if (!card?.buildGeometry) throw Error("Missing adjustable fixture");
    return card.buildGeometry(
      { ...card.presets[0]?.values, ...edits },
      { geometryQuality: "ultra" },
    );
  }
  expect(ray(await inspect("platform-screen", { travel: 1 }), 0.18, 1.64)).toBe("");
  expect(ray(await inspect("fare-gate", { action: 90 }), 0.16, 0.46)).toBe("");
  expect(ray(await inspect("stair-hood", { rear: false }), 0.02, 0.8)).toBe("");
  expect(
    ray(
      await inspect("dock-fender", {
        diameter: 0.4,
        projection: 0.1,
        flange: 0.25,
        thickness: 0.03,
      }),
      0.25,
      0.3,
      [2, 1, 0],
    ),
  ).toBe("");
  expect(ray(await inspect("mooring-cleat", { length: 1 }), 0.013, 0.14)).toBe("");
  const gate = measure(await inspect("fare-gate", { reader: false }));
  expect([...gate.ids].some((id) => id.includes("reader") || id.includes("glyph.tap"))).toBe(false);
  const kiosk = measure(await inspect("ticket-machine", { rows: 0, card: false, returns: false }));
  expect([...kiosk.ids].some((id) => id.startsWith("payment.") || id.startsWith("keys"))).toBe(
    false,
  );
});
