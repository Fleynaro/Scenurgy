import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { canonicalHash, parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import {
  applyPose,
  checkedGalleryValues,
  hashAssetRecipe,
  validateBuiltAsset,
  validatePreparedAsset,
  type GeometryBatch,
  type GalleryBuilder,
  type GalleryModel,
  type GalleryValues,
  type ProviderInput,
  type ProviderData,
} from "@scenurgy/asset-sdk";
import { utilities, utilitiesManifest } from "@scenurgy/utilities-pack";
import cards from "@scenurgy/utilities-pack/gallery";

const levels = ["near", "mid", "far"];
/** @param model - Real emitted meshes. @returns Independent buffer cost, identity
 * digest and the ordered partition of physical surface owners. */
function audit(model: GalleryModel) {
  const hash = createHash("sha256"),
    owners = new Set<string>(),
    channels = new Set<string>();
  let triangles = 0,
    bytes = 0,
    bottom = Infinity;
  for (const mesh of model.meshes) {
    const { indices, positions, normals } = mesh;
    if (!normals || !mesh.material || channels.has(mesh.material))
      throw Error("Missing or duplicate utility draw");
    channels.add(mesh.material);
    triangles += indices.length / 3;
    bytes += positions.byteLength + indices.byteLength + normals.byteLength;
    hash.update(indices).update(positions).update(normals);
    for (let i = 1; i < positions.length; i += 3)
      bottom = Math.min(bottom, positions[i] ?? Infinity);
    let cursor = 0;
    for (const range of mesh.surfaces ?? [
      { part: mesh.part, slot: mesh.part, firstIndex: 0, indexCount: indices.length },
    ]) {
      if (
        range.firstIndex !== cursor ||
        range.indexCount <= 0 ||
        range.indexCount % 3 ||
        range.part !== range.slot ||
        owners.has(range.part)
      )
        throw Error("Unmapped utility surface: " + range.part);
      cursor += range.indexCount;
      owners.add(range.part);
    }
    if (cursor !== indices.length) throw Error("Incomplete surface partition");
  }
  expect(bottom).toBeCloseTo(0, 5);
  expect(channels.size).toBeLessThanOrEqual(8);
  return { bytes, triangles, owners, digest: hash.digest("hex") };
}
/** @param id - Gallery suffix. @param overrides - Held-out assignments. */
async function model(id: string, overrides: GalleryValues = {}) {
  const c = cards.find((item) => item.id === id),
    preset = c?.presets[0];
  if (!c || !preset) throw Error("Missing utility " + id);
  return c.build({ ...preset.values, ...overrides });
}
/** @param card - Installed builder. @param high - Select the upper or lower
 * boundary. Keep cross-field constraints explicit, not silently clamped by the builder. */
function boundary(card: GalleryBuilder, high: boolean) {
  const result: Record<string, number | boolean | string> = {};
  for (const f of card.fields) {
    if (f.kind === "range") result[f.key] = high ? f.max : f.min;
    if (f.kind === "toggle") result[f.key] = high;
    if (f.kind === "select") result[f.key] = f.options.at(high ? -1 : 0)?.value ?? "";
  }
  return result;
}
for (const c of cards) {
  it(
    c.id + " checks all examples and unseen bounds through Models / SDK at three levels",
    async () => {
      const initial = c.presets[0];
      if (!initial) throw Error("Missing baseline");
      expect(c.fields.length).toBeGreaterThanOrEqual(18);
      expect(c.fields.some((f) => f.key === "style" || f.key === "era")).toBe(false);
      const seen = new Set<string>();
      for (const [i, settings] of [
        ...c.presets.map((p) => p.values),
        boundary(c, true),
        boundary(c, false),
      ].entries()) {
        let previous: ReturnType<typeof audit> | undefined, facts: GalleryModel["facts"];
        for (const lod of levels) {
          const m = await c.build(checkedGalleryValues(c, { ...settings, lod }));
          const current = audit(m);
          expect(current.triangles).toBeGreaterThan(0);
          expect(current.triangles).toBeLessThan(50000);
          expect(current.bytes).toBeLessThan(8 * 1024 * 1024);
          if (previous) {
            expect(current.bytes).toBeLessThan(previous.bytes);
            expect(current.triangles).toBeLessThan(previous.triangles);
            for (const part of current.owners)
              if (!previous.owners.has(part)) throw Error("Invented distant part: " + part);
            for (const k of ["Parts", "Attachments", "Supports", "Colliders"])
              expect(m.facts?.[k]).toBe(facts?.[k]);
          } else {
            facts = m.facts;
            if (i < c.presets.length) seen.add(current.digest);
            if (i === 0)
              expect(audit(await c.build(initial.values)).digest).toEqual(current.digest);
          }
          previous = current;
        }
      }
      expect(seen.size).toBe(c.presets.length);
      for (const edit of [
        { style: "historic" },
        { wear: NaN },
        { gloss: 0.504 },
        { body: -1 },
        { lod: "invisible" },
      ])
        await expect(c.build({ ...initial.values, ...edit })).rejects.toThrow();
    },
    20000,
  );
}

/** @param m - Gallery output. @param a - Horizontal probe coordinate.
 * @param b - Other screen coordinate. @param down - Look along -Y, otherwise -Z.
 * @returns Nearest actual triangle owner using signed edge-function barycentrics,
 * not the collision proxy or a list of expected logical parts. */
function pick(m: GalleryModel, a: number, b: number, down = false) {
  let best = -Infinity,
    owner = "";
  for (const mesh of m.meshes) {
    const at = (index: number, component: number) =>
      mesh.positions[(mesh.indices[index] ?? NaN) * 3 + component] ?? NaN;
    const y = down ? 2 : 1,
      z = down ? 1 : 2;
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const x0 = at(i, 0),
        y0 = at(i, y),
        ax = at(i + 1, 0) - x0,
        ay = at(i + 1, y) - y0,
        bx = at(i + 2, 0) - x0,
        by = at(i + 2, y) - y0;
      const det = ax * by - ay * bx;
      if (Math.abs(det) < 1e-12) continue;
      const u = ((a - x0) * by - (b - y0) * bx) / det,
        v = ((b - y0) * ax - (a - x0) * ay) / det;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const depth = at(i, z) * (1 - u - v) + at(i + 1, z) * u + at(i + 2, z) * v;
      if (depth <= best) continue;
      best = depth;
      owner =
        mesh.surfaces?.find((r) => i >= r.firstIndex && i < r.firstIndex + r.indexCount)?.part ??
        mesh.part;
    }
  }
  return owner;
}
it("preserves the physical bore, sees the far blank through a bell, and sees the near blank first", async () => {
  for (const lod of levels) {
    const p = {
      lod,
      radius: 0.2,
      wall: 0.06,
      rise: 0.2,
      frontLip: 1.42,
      rearLip: 1.42,
      front: "bell",
      rear: "flange",
    };
    const y = 0.2 * (1.42 + 0.05) + 0.2;
    const open = await model("pipe-section", p);
    expect(pick(open, 0.009, y + 0.015)).toBe("");
    expect(pick(open, 0.158, y + 0.015)).toBe("");
    expect(pick(await model("pipe-section", { ...p, rear: "cap" }), 0.009, y + 0.015)).toBe(
      "rear.cap.blank",
    );
    expect(
      pick(await model("pipe-section", { ...p, front: "cap", rear: "cap" }), 0.009, y + 0.015),
    ).toBe("front.cap.blank");
  }
});
it("a broken slat removes its own surface, never the tie below it", async () => {
  for (const lod of levels) {
    const p = { lod, width: 1, depth: 0.5, bars: 5, cross: 1, fill: 0.45, opening: 0.8 };
    const fitted = await model("drain-grate", p),
      broken = await model("drain-grate", { ...p, missing: 3 });
    expect(pick(fitted, 0.001, 0.08, true)).toBe(lod === "far" ? "rack.bar.2" : "rack.rib.2");
    expect(pick(broken, 0.001, 0.08, true)).toBe("");
    expect(pick(broken, 0.001, 0.004, true)).toBe("ties.bar.0");
    expect(pick(broken, 0.48, 0.002, true)).toBe("casting.frame.outer");
  }
});
it("rejects impossible component addresses and intersecting service fixtures", async () => {
  await expect(model("drain-grate", { bars: 2, missing: 4 })).rejects.toThrow(/slat/);
  await expect(
    model("water-stand", {
      height: 0.81,
      tapHeight: 0.68,
      basinHeight: 0.47,
      drop: 0.13,
      tapSize: 0.036,
    }),
  ).rejects.toThrow(/spout/);
});
it("preserves independent matching, omissions and material-only edits", async () => {
  const pole = await model("service-pole", {
    paired: 3,
    levels: 4,
    fins: 4,
    stock: "stone",
    squared: true,
    brace: false,
  });
  expect([...audit(pole).owners].filter((k) => k.includes(".insulator."))).toHaveLength(96);
  expect([...audit(pole).owners].some((k) => k.includes(".brace."))).toBe(false);
  const bare = await model("service-cabinet", { bays: 3, grab: false, indicators: 0, vents: 0 });
  expect([...audit(bare).owners].filter((k) => k.includes(".door."))).toHaveLength(3);
  expect([...audit(bare).owners].some((k) => /handle|louver|lamp/u.test(k))).toBe(false);
  const fan = await model("condenser", { rows: 3, columns: 1, blades: 9, rings: 0, struts: 0 });
  expect([...audit(fan).owners].filter((k) => k.includes(".blade."))).toHaveLength(27);
  expect([...audit(fan).owners].some((k) => k.includes(".guard."))).toBe(false);
  const post = await model("water-stand", { dual: true, bowls: false });
  expect([...audit(post).owners].filter((k) => k.includes(".outlet."))).toHaveLength(2);
  expect([...audit(post).owners].some((k) => k.includes(".bowl."))).toBe(false);
  const hatch = await model("access-cover", { badge: false, rings: 0, spokes: 0 });
  expect(pick(hatch, 0.001, 0.003, true)).toBe("lid.disk.plate");
  const first = await model("hydrant", { chain: false, branches: 4 }),
    second = await model("hydrant", {
      chain: false,
      branches: 4,
      body: 0x445566,
      wear: 0.92,
      gloss: 0.2,
    });
  expect(audit(first).digest).toBe(audit(second).digest);
  expect(first.meshes.map((m) => m.color)).not.toEqual(second.meshes.map((m) => m.color));
});

/** @param meshes - Actual world-independent draw streams.
 * @param x - Horizontal port centre. @param z - Port depth.
 * @returns True only when a horizontal triangle on the floor covers this
 * support point. Signed edge tests admit a shared rim edge from either side. */
function contacts(meshes: readonly GeometryBatch[], x: number, z: number) {
  for (const { positions, indices } of meshes) {
    const at = (i: number, j: number) => positions[3 * (indices[i] ?? NaN) + j] ?? NaN;
    for (let i = 0; i < indices.length; i += 3) {
      if (Math.max(Math.abs(at(i, 1)), Math.abs(at(i + 1, 1)), Math.abs(at(i + 2, 1))) > 1e-6)
        continue;
      const edge = (a: number, b: number) =>
        (at(b, 0) - at(a, 0)) * (z - at(a, 2)) - (at(b, 2) - at(a, 2)) * (x - at(a, 0));
      const signs = [edge(i, i + 1), edge(i + 1, i + 2), edge(i + 2, i)];
      if (signs.every((d) => d >= -1e-8) || signs.every((d) => d <= 1e-8)) return true;
    }
  }
  return false;
}
it("uses equal-sized links instead of shrinking the centre of the drape", async () => {
  const m = await model("hydrant", { height: 1.43, chainDrop: 0.24, extension: 1.08 });
  const diameters: number[] = [];
  for (const mesh of m.meshes)
    for (const range of mesh.surfaces ?? []) {
      if (!range.part.startsWith("keeper.loop.")) continue;
      // Every link has the same Euclidean span regardless of its changing
      // orientation. Measure true pair distances, not axis-aligned projections.
      const points = Array.from(
        new Set(mesh.indices.subarray(range.firstIndex, range.firstIndex + range.indexCount)),
      );
      const at = (i: number, j: number) => mesh.positions[3 * i + j] ?? NaN;
      let span = 0;
      for (const a of points)
        for (const b of points)
          if (a < b)
            span = Math.max(
              span,
              Math.hypot(at(b, 0) - at(a, 0), at(b, 1) - at(a, 1), at(b, 2) - at(a, 2)),
            );
      diameters.push(span);
    }
  expect(diameters.length).toBeGreaterThan(10);
  expect(Math.max(...diameters) - Math.min(...diameters)).toBeLessThan(1e-6);
});

it("replays all sparse SDK recipes, verifies contact and term closure and fences altered records", async () => {
  const digest = await canonicalHash(utilitiesManifest),
    frame = parseDurableId("test:utility", ""),
    job = parseLocalId("unit", "");
  const pin = { digest, namespace: "utilities", version: utilitiesManifest.version };
  const token = {
    world: frame,
    session: frame,
    timeline: frame,
    branch: job,
    job,
    writerEpoch: 1,
    revision: 0,
  };
  const budget = { work: 32, bytes: 8 * 1024 * 1024, triangles: 50000 };
  const input: ProviderInput<ProviderData> = {
    params: {},
    frame,
    feature: "isolated",
    reads: [],
    token,
    budget,
    scope: { min: [-16, -16, -16], max: [16, 16, 16] },
    seed: parseWorldSeed(137),
    catalog: digest,
    dependencyFingerprint: digest,
  };
  const terms = new Set(utilitiesManifest.symbols.map((s) => s.id));
  expect(terms.size).toBe(utilitiesManifest.symbols.length);
  for (const member of utilities.current.link(pin)) {
    const op = member.open(),
      controller = new AbortController(),
      control = { signal: controller.signal };
    const r = await op.prepare(input, control);
    if (r.kind !== "Witness") throw Error("Missing fixture: " + member.id);
    const prepared = validatePreparedAsset(structuredClone(r.value)),
      c = prepared.construction;
    expect(c.colliders.length).toBeGreaterThan(0);
    expect(c.supports.length).toBeGreaterThan(0);
    expect(c.attachments.length).toBeGreaterThan(0);
    for (const support of c.supports) {
      expect(support.pose.position[1]).toEqual(0);
      expect(support.loadNewtons).toBeGreaterThan(0);
    }
    for (const term of [
      ...c.parts.map((p) => p.type),
      ...c.slots.flatMap((s) => [s.substance, s.appearance]),
      ...c.supports.map((s) => s.contract),
      ...c.attachments.map((s) => s.contract),
    ])
      if (!terms.has(term)) throw Error("Unregistered utility term: " + term);
    if (member.id === "utilities:make.pipe-section")
      for (const port of c.attachments) {
        const tip = applyPose([0, 1, 0], port.pose);
        expect(Math.abs(tip[2])).toBeCloseTo(Math.abs(port.pose.position[2]) + 1, 6);
      }
    const request = { prepared, token, budget, level: 0 };
    for (const level of [0, 1, 2]) {
      const b = await op.build({ ...request, level }, control);
      if (b.kind !== "Witness") throw Error("Cannot replay: " + member.id);
      const metrics = validateBuiltAsset(prepared, b.value);
      for (const support of c.supports) {
        const [x, , z] = support.pose.position;
        expect(contacts(b.value.geometry, x, z), member.id + " / " + support.id).toBe(true);
      }
      expect(metrics.triangles).toBe(c.lods[level]?.maxTriangles);
      expect(metrics.bytes).toBeLessThanOrEqual(c.lods[level]?.maxBytes ?? 0);
    }
    expect(await op.build({ ...request, budget: { ...budget, triangles: 1 } }, control)).toEqual({
      kind: "Unknown",
      reason: "BudgetExceeded",
    });
    expect(await op.prepare({ ...input, budget: { ...budget, work: 0 } }, control)).toEqual({
      kind: "Unknown",
      reason: "BudgetExceeded",
    });
    expect(await op.build({ ...request, level: 3 }, control)).toEqual({
      kind: "Unknown",
      reason: "Unsupported",
    });
    const forged = {
      ...prepared,
      construction: {
        ...c,
        attachments: [],
        lods: c.lods.map((l) => ({ ...l, ports: c.supports.map((s) => s.id) })),
      },
    };
    const { digest: old, ...record } = forged;
    const replacement = await hashAssetRecipe(record);
    expect(old).not.toBe(replacement);
    await expect(
      op.build({ ...request, prepared: { ...forged, digest: replacement } }, control),
    ).rejects.toThrow(/mismatch/);
    await expect(
      op.build({ ...request, prepared: { ...prepared, packageDigest: "0".repeat(64) } }, control),
    ).rejects.toThrow();
    controller.abort();
    await expect(op.build(request, control)).rejects.toThrow();
  }
}, 20000);
