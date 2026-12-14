import {
  Catalog,
  canonicalHash,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import {
  composePoses,
  rotateVector,
  validatePreparedAsset,
  validateBuiltAsset,
  hashAssetRecipe,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import { ruralStock, ruralManifest } from "@scenurgy/rural-stock-pack";
import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/rural-stock-pack/gallery";

/** @param m - Actual model served to the public inspector. Check the index
 * stream independently, including the SDK's single-surface fast path. */
function survey(m: GalleryModel) {
  const owners = new Set<string>(),
    hash = createHash("sha256");
  let bytes = 0,
    triangles = 0,
    low = Infinity;
  for (const mesh of m.meshes) {
    const { positions, normals, indices } = mesh;
    if (!normals || normals.length !== positions.length) throw Error("Incomplete vertex");
    hash.update(positions).update(normals).update(indices);
    bytes += positions.byteLength + normals.byteLength + indices.byteLength;
    triangles += indices.length / 3;
    for (let j = 1; j < positions.length; j += 3) low = Math.min(low, positions[j] ?? NaN);
    let start = 0;
    for (const span of mesh.surfaces ?? [
      { part: mesh.part, slot: mesh.part, firstIndex: 0, indexCount: indices.length },
    ]) {
      if (
        span.part !== span.slot ||
        owners.has(span.part) ||
        span.firstIndex !== start ||
        span.indexCount <= 0 ||
        span.indexCount % 3 !== 0
      )
        throw Error("Invalid owner " + span.part);
      owners.add(span.part);
      start += span.indexCount;
    }
    expect(start).toBe(indices.length);
  }
  return { bytes, triangles, owners, low, hash: hash.digest("hex") };
}
const levels = ["near", "mid", "far"] as const;
for (const card of cards) {
  it(
    card.id + " admits independent edits at each LOD without changing physical facts",
    async () => {
      const first = card.presets[0];
      if (!first) throw Error("Missing examples");
      const extremes = [0, 1, 2, 3].map((k) =>
        Object.fromEntries(
          card.fields.map((f, i) => {
            const high = k === 0 ? false : k === 1 ? true : (i + k) % 2 === 0;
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
                    : (first.values[f.key] ?? ""),
            ];
          }),
        ),
      );
      const hashes = new Set<string>();
      for (const [i, p] of [...card.presets.map((v) => v.values), ...extremes].entries()) {
        let before: ReturnType<typeof survey> | undefined, metadata: GalleryModel["facts"];
        for (const lod of levels) {
          const model = await card.build({ ...p, lod }),
            report = survey(model);
          expect(report.low).toBeCloseTo(0, 5);
          expect(report.triangles).toBeGreaterThan(0);
          expect(report.triangles).toBeLessThan(50000);
          expect(report.bytes).toBeLessThan(8 * 1024 * 1024);
          expect(model.meshes.length).toBeLessThanOrEqual(9);
          expect(new Set(model.meshes.map((m) => m.material)).size).toBe(model.meshes.length);
          if (before) {
            expect(report.triangles).toBeLessThan(before.triangles);
            expect(report.bytes).toBeLessThan(before.bytes);
            for (const part of report.owners)
              if (!before.owners.has(part)) throw Error("New coarse part " + part);
            for (const field of ["Provider", "Parts", "Colliders", "Supports", "Attachments"])
              expect(model.facts?.[field]).toBe(metadata?.[field]);
          } else {
            metadata = model.facts;
            if (i < card.presets.length) hashes.add(report.hash);
            if (i === 0) expect(survey(await card.build(p)).hash).toBe(report.hash);
          }
          before = report;
        }
      }
      expect(hashes.size).toBe(card.presets.length);
      for (const change of [
        { style: "gothic" },
        { lod: "cheap" },
        { wear: NaN },
        { gloss: 1.25 },
        { gloss: 0.125 },
      ])
        await expect(card.build({ ...first.values, ...change })).rejects.toThrow();
    },
    30000,
  );
}

/** @param id - Bookmark leaf. @param edits - Independent controls, not labels. */
function model(id: string, edits: GalleryValues) {
  const card = cards.find((c) => c.id === id);
  if (!card || !card.presets[0]) throw Error("No rural card");
  return card.build({ ...card.presets[0].values, ...edits });
}
it("keeps both entrances independent of side glass loss", async () => {
  const changes = { bays: 2, pitch: 1.43, width: 2.12, door: 0.48, opening: 1, rearDoor: true };
  const open = await model("greenhouse", changes);
  const bare = await model("greenhouse", { ...changes, missing: 1 });
  expect(Number(open.facts?.Colliders) - Number(bare.facts?.Colliders)).toBe(8);
  expect(open.meshes.find((m) => m.material === "rural-stock:finish.glass")?.opacity).toBeCloseTo(
    0.25,
  );
});

/** @param m - Actual index streams. @param x - Cast coordinate in metres.
 * @param v - Second coordinate. @param top - Look down from +Y instead
 * of straight in from +Z. @returns First physical surface owner's local id.
 * The test computes barycentric depth itself. A solid proxy cannot satisfy
 * a ray probe, and a nearer surface cannot be skipped by a matching label. */
function hit(m: GalleryModel, x: number, v: number, top = false) {
  let closest = -Infinity,
    id = "";
  for (const mesh of m.meshes) {
    const coord = (i: number, k: number) => mesh.positions[(mesh.indices[i] ?? NaN) * 3 + k] ?? NaN;
    const V = top ? 2 : 1,
      D = top ? 1 : 2;
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const a = coord(i, 0),
        b = coord(i, V);
      const dx1 = coord(i + 1, 0) - a,
        dy1 = coord(i + 1, V) - b,
        dx2 = coord(i + 2, 0) - a,
        dy2 = coord(i + 2, V) - b;
      const det = dx1 * dy2 - dx2 * dy1;
      if (Math.abs(det) < 1e-12) continue;
      const u = ((x - a) * dy2 - (v - b) * dx2) / det,
        t = ((v - b) * dx1 - (x - a) * dy1) / det;
      if (u < 0 || t < 0 || u + t > 1) continue;
      const depth = coord(i, D) * (1 - u - t) + u * coord(i + 1, D) + t * coord(i + 2, D);
      if (depth > closest) {
        closest = depth;
        id =
          mesh.surfaces?.find((s) => i >= s.firstIndex && i < s.firstIndex + s.indexCount)?.part ??
          mesh.part;
      }
    }
  }
  return id;
}
it("sees through sliding leaves, not through the optional rear glass", async () => {
  for (const lod of levels) {
    const p = {
      lod,
      bays: 1,
      width: 2.13,
      pitch: 1.52,
      door: 0.45,
      opening: 1,
      rearDoor: true,
      missing: 0.37,
      seed: 337,
    };
    expect(hit(await model("greenhouse", p), 0.151, 1.23)).toBe("");
    expect(hit(await model("greenhouse", { ...p, opening: 0 }), 0.151, 1.23)).toBe(
      "front.right.pane.0",
    );
    expect(hit(await model("greenhouse", { ...p, rearDoor: false }), 0.151, 1.23)).toBe(
      "rear.pane.centre",
    );
  }
});
it("keeps a dry trough open and removes water without adding collision", async () => {
  for (const lod of levels) {
    const p = {
      lod,
      depth: 0.81,
      length: 1.56,
      flare: 0.81,
      plumbing: false,
      base: "stone",
      hoops: 9,
    };
    const dry = await model("stock-trough", { ...p, fill: 0 }),
      wet = await model("stock-trough", { ...p, fill: 0.32 });
    expect(hit(dry, 0.069, 0.027, true)).toBe("basin.floor.pan");
    expect(hit(wet, 0.069, 0.027, true)).toBe("basin.water.line");
    expect(wet.facts?.Colliders).toBe(dry.facts?.Colliders);
  }
});
it("preserves air in a spoke gap and a bare ring without inventing a terrain cap", async () => {
  for (const lod of levels) {
    const p = { lod, length: 0.74, radius: 0.2, spokes: 6, paired: false, depth: 0.49 };
    expect(hit(await model("wheelbarrow", p), -0.625, 0.292)).toBe("");
    expect(hit(await model("wheelbarrow", { ...p, spokes: 0 }), -0.625, 0.292)).toBe(
      "centre.core.0",
    );
    const curb = await model("draw-well", {
      lod,
      bore: 1.01,
      blocks: 11,
      wall: 0.18,
      windlass: false,
      canopy: false,
    });
    expect(hit(curb, 0.07, 0.03, true)).toBe("");
    expect(hit(curb, 0.62, 0.021, true)).toMatch(/^course[.]5[.]coping[.]/u);
  }
});
it("separates stripped sails, jump count, bale bindings and folding trellis faces", async () => {
  const sail = { blades: 9, phase: 0 };
  const stripped = await model("windpump", {
    blades: sail.blades,
    azimuth: sail.phase,
    missing: 1,
    pump: false,
    tail: false,
  });
  const intact = await model("windpump", {
    blades: sail.blades,
    azimuth: sail.phase,
    missing: 0,
    pump: false,
    tail: false,
  });
  const count = (m: GalleryModel, r: string) =>
    [...survey(m).owners].filter((id) => id.includes("." + r + ".")).length;
  expect(count(stripped, "blade")).toBe(0);
  expect(count(stripped, "spoke")).toBe(9);
  expect(count(intact, "blade")).toBe(9);
  const rails = await model("horse-jump", {
    poleCount: 4,
    flags: false,
    stripes: 3,
    height: 1.08,
    square: true,
    slats: 0,
  });
  expect(count(rails, "pole")).toBe(4);
  expect(count(rails, "stripe")).toBe(12);
  expect(count(rails, "marker")).toBe(0);
  const unbound = await model("hay-bale", { ties: 0, roll: false, flakes: 7, loose: 0 });
  expect(count(unbound, "binding")).toBe(0);
  expect(count(unbound, "flake")).toBe(7);
  const twin = await model("trellis", { twin: true, bars: 8, crossed: false, rows: 5 });
  expect(count(twin, "slat")).toBe(16);
  expect(count(twin, "wire")).toBe(0);
});

/** @param p - A point measured independently from a mesh or ground port.
 * @param q - Oriented proxy frame. @param size - Full proxy width, length
 * and depth. Use quaternion inversion, not the provider's construction basis. */
function covers(p: Vec3, q: LocalPose, size: Vec3) {
  const [x, y, z, w] = q.rotation,
    [a, b, c] = q.position;
  const v = rotateVector([p[0] - a, p[1] - b, p[2] - c], [-x, -y, -z, w]);
  return v.every((coord, i) => Math.abs(coord) < (size[i] ?? NaN) / 2 + 1e-5);
}
/** @param id - Public operation leaf. @param params - Sparse caller assignment.
 * Exercise the installed provider, not a helper reimplementing construction. */
async function install(id: string, params: GalleryValues = {}) {
  const digest = await canonicalHash(ruralManifest);
  const pin = { namespace: ruralManifest.namespace, version: ruralManifest.version, digest };
  const catalog = await Catalog.open([pin], [{ ...pin, symbols: ruralManifest.symbols }]);
  const linked = ruralStock.current.link(pin).find((v) => v.id === "rural-stock:make." + id);
  if (!linked) throw Error("Missing rural registration");
  const op = linked.open(),
    frame = parseDurableId("rural:probe", ""),
    job = parseLocalId("job", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: job,
    job,
  };
  const controller = new AbortController(),
    control = { signal: controller.signal };
  const budget = { work: 24, bytes: 8 * 1024 * 1024, triangles: 50000 };
  const input = {
    frame,
    feature: "anonymous",
    scope: { min: [-16, -16, -16], max: [16, 16, 16] },
    reads: [],
    catalog: catalog.lock,
    dependencyFingerprint: digest,
    seed: parseWorldSeed(512),
    budget,
    token,
    params,
  } as const;
  const result = await op.prepare(input, control);
  if (result.kind !== "Witness") throw Error("Unexpected refusal");
  return {
    op,
    controller,
    control,
    input,
    request: { prepared: validatePreparedAsset(result.value), token, budget, level: 0 },
  };
}
it("checks surveyed bearing contacts, material symbols, rotated box containment and byte bounds", async () => {
  const symbols = new Set(ruralManifest.symbols.map((s) => s.id));
  expect(cards.map((c) => c.id)).toEqual([
    "greenhouse",
    "hay-bale",
    "stock-trough",
    "horse-jump",
    "trellis",
    "draw-well",
    "wheelbarrow",
    "windpump",
  ]);
  for (const card of cards) {
    const { op, request, control } = await install(card.id);
    const { prepared } = request,
      c = prepared.construction;
    for (const part of c.parts) if (!symbols.has(part.type)) throw Error("Unregistered part");
    for (const slot of c.slots) {
      if (!symbols.has(slot.appearance) || !symbols.has(slot.substance))
        throw Error("Unregistered surface");
      const clear = slot.substance.endsWith(".glazing") || slot.substance.endsWith(".water");
      if ((slot.optical.kind === "transmissive") !== clear) throw Error("Substance mismatch");
    }
    const solids = new Map<string, (point: Vec3) => boolean>();
    const parts = new Map(c.parts.map((p) => [p.id, p]));
    for (const proxy of c.colliders) {
      const part = parts.get(proxy.part);
      if (!part || proxy.response !== "solid" || proxy.shape.kind !== "box")
        throw Error("Invalid proxy");
      const q = composePoses(part.pose, proxy.pose),
        size = proxy.shape.size;
      solids.set(proxy.part, (p) => covers(p, q, size));
    }
    expect(c.supports.length).toBeGreaterThan(0);
    for (const contact of c.supports) {
      const p = contact.pose.position;
      expect(p[1]).toBe(0);
      expect([...solids.values()].some((test) => test(p))).toBe(true);
    }
    for (const level of [0, 1, 2]) {
      const r = await op.build({ ...request, level, prepared: structuredClone(prepared) }, control);
      if (r.kind !== "Witness") throw Error("Restoration refused");
      const check = validateBuiltAsset(prepared, r.value),
        lod = c.lods[level];
      expect(check.triangles).toBe(lod?.maxTriangles);
      expect(check.bytes).toBeLessThanOrEqual(lod?.maxBytes ?? 0);
      for (const batch of r.value.geometry)
        for (const range of batch.surfaces) {
          const inside = solids.get(range.slot);
          if (!inside) continue;
          for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++) {
            const j = 3 * (batch.indices[i] ?? NaN),
              v = batch.positions;
            if (!inside([v[j] ?? NaN, v[j + 1] ?? NaN, v[j + 2] ?? NaN]))
              throw Error("Leaking proxy " + range.slot);
          }
        }
    }
  }
}, 25000);
it("rejects changed construction even after a new outer digest; enforces worker leases", async () => {
  const { op, request, input, controller, control } = await install("wheelbarrow", {
    spokes: 7,
    paired: true,
    rake: 0.88,
  });
  const { prepared, budget } = request;
  const small = { ...budget, bytes: 12 };
  expect(await op.prepare({ ...input, budget: small }, control)).toEqual({
    kind: "Unknown",
    reason: "BudgetExceeded",
  });
  expect(await op.build({ ...request, budget: { ...budget, triangles: 1 } }, control)).toEqual({
    kind: "Unknown",
    reason: "BudgetExceeded",
  });
  expect(await op.build({ ...request, level: 3 }, control)).toEqual({
    kind: "Unknown",
    reason: "Unsupported",
  });
  const { digest, ...base } = prepared;
  const changed = {
    ...base,
    construction: { ...prepared.construction, colliders: prepared.construction.colliders.slice(1) },
  };
  const forged = { ...changed, digest: await hashAssetRecipe(changed) };
  expect(forged.digest).not.toBe(digest);
  await expect(op.build({ ...request, prepared: forged }, control)).rejects.toThrow();
  await expect(op.prepare({ ...input, params: { style: "antique" } }, control)).rejects.toThrow();
  controller.abort();
  await expect(op.build(request, control)).rejects.toThrow();
});
