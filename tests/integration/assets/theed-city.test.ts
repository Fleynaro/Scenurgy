import { describe, expect, it } from "vitest";
import { assetRecipeLimits, validateBuiltAsset, type GeometryBatch } from "@scenurgy/asset-sdk";
import { canonicalHash, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import {
  planTheed,
  buildOriginal,
  survey,
  thresholds,
  buildTheed,
  connect,
  theedCityCards,
  budget,
  theedSymbols,
} from "@scenurgy/star-wars-pack/levels/theed-city";

async function assertValid(
  r: Awaited<ReturnType<typeof buildTheed>> | Awaited<ReturnType<typeof buildOriginal>>,
) {
  const geometry = r.model.meshes.map((m, i): GeometryBatch => {
    if (!m.normals || !m.surfaces) throw Error("Unbound geometry");
    return {
      id: parseLocalId("draw." + i, ""),
      positions: m.positions,
      normals: m.normals,
      indices: m.indices,
      surfaces: m.surfaces,
      mapping: { kind: "triplanar", metresPerUnit: 1 },
    };
  });
  const catalog = await canonicalHash(theedSymbols);
  const data = {
    provider: parseSymbol("star-wars:canal.resident", ""),
    outputType: parseSymbol("star-wars:canal.part.precinct", ""),
    catalog,
    dependencyFingerprint: catalog,
    packageDigest: catalog,
    recipeVersion: 1,
    construction: r.construction,
  };
  const digest = await canonicalHash(["scenurgy.recipe.v1", data], {
    ...assetRecipeLimits,
    maxBytes: budget.maxRecords * 416,
    maxArrayItems: budget.maxRecords,
    maxNodes: budget.maxRecords * 24,
  });
  validateBuiltAsset(
    { ...data, digest },
    { schemaVersion: 1, recipe: digest, level: 0, geometry },
    budget,
  );
}
describe("Theed canal quarter", () => {
  it("validates every occurrence, slot, normal and contact binding", async () => {
    const r = await buildTheed();
    await assertValid(r);
    expect(r.facts.Modules).toBe(8);
    expect(r.facts.Joints).toBe(7);
    console.log(r.facts);
  }, 12000);
  it("exposes connected alternate routes, not tint-only seeds", () => {
    const layouts = new Set<string>();
    for (let seed = 0; seed < 35; seed++) {
      const p = { seed, turn: -2, ascentFirst: -1, spur: -1 };
      const l = planTheed(p);
      expect(l.joints).toHaveLength(l.pieces.length - 1);
      expect(l.sockets).toEqual(planTheed(p).sockets);
      layouts.add([l.early, l.turn, l.spur].join());
    }
    expect(layouts.size).toBeGreaterThan(6);
    const [a, b] = planTheed().sockets;
    if (!a || !b) throw Error("Missing sockets");
    expect(() => connect(a, b)).toThrow();
    expect(() => planTheed({ rise: 30 })).toThrow();
  });
  it("preserves contacts across all LOD and quality choices", async () => {
    const r = await buildTheed();
    for (const lod of [1, 2]) {
      const low = await buildTheed({ lod }, undefined, "eco");
      expect(low.construction.colliders).toEqual(r.construction.colliders);
      expect(low.construction.attachments).toEqual(r.construction.attachments);
      expect(low.facts.Triangles).toBeLessThan(r.facts.Triangles);
      console.log(low.facts);
    }
  }, 12000);
  it("resolves all independent presets with live owners", async () => {
    for (const card of theedCityCards)
      for (const preset of card.presets) {
        const m = await card.build({ ...preset.values, lod: 2 });
        const owners = new Set(m.meshes.flatMap((g) => g.surfaces?.map((s) => s.part) ?? []));
        for (const control of m.mechanisms?.controls ?? [])
          for (const x of control.outputs) expect(owners.has(x.part)).toBe(true);
        for (const w of m.water ?? [])
          for (const owner of w.surfaces) expect(owners.has(owner)).toBe(true);
      }
  }, 12000);
});

/** Sample the actual collision soup, not a declared centerline or an AABB.
 * Probe inside each portal on both sides and in the body of each tread.
 * The signed 2D barycentric formula works through oblique junctions. */
function floorAt(contact: Float32Array, x: number, y: number, z: number) {
  for (let i = 0; i < contact.length; i += 9) {
    if (
      Math.abs((contact[i + 1] ?? Infinity) - y) > 0.0001 ||
      Math.abs((contact[i + 4] ?? Infinity) - y) > 0.0001 ||
      Math.abs((contact[i + 7] ?? Infinity) - y) > 0.0001
    )
      continue;
    const X = Number(contact[i]),
      Z = Number(contact[i + 2]),
      u = Number(contact[i + 3]) - X,
      v = Number(contact[i + 5]) - Z,
      w = Number(contact[i + 6]) - X,
      t = Number(contact[i + 8]) - Z;
    const d = u * t - v * w;
    if (d >= -1e-8) continue;
    const a = ((x - X) * t - (z - Z) * w) / d,
      b = ((z - Z) * u - (x - X) * v) / d;
    if (a >= -1e-5 && b >= -1e-5 && a + b <= 1.00001) return true;
  }
  return false;
}
it("keeps the measured aisle supported through turns, gates and stair landings", async () => {
  for (const turn of [-1, 0, 1]) {
    const { plan, contact } = await buildTheed({ turn, ascentFirst: turn === 1 ? 0 : 1, lod: 2 });
    for (const s of plan.sockets) {
      for (const side of [-1, 0, 1]) {
        const dx = Math.cos(s.yaw),
          dz = Math.sin(s.yaw);
        const x = s.at[0] - 0.03 * dx - side * s.width * 0.47 * dz;
        const z = s.at[2] - 0.03 * dz + side * s.width * 0.47 * dx;
        expect(floorAt(contact, x, s.at[1], z), s.via).toBe(true);
      }
    }
    const stairs = plan.pieces.find((m) => m.kind === "flight");
    if (!stairs) throw Error("No upper access");
    for (let i = 0; i < stairs.steps; i++) {
      const p = stairs.entry.p(
        0,
        (stairs.rise * (i + 1)) / stairs.steps,
        1 + (i + 0.5) * plan.c.tread,
      );
      expect(floorAt(contact, ...p)).toBe(true);
    }
  }
}, 10000);

it("repeats the same providers with local edits but never aliases movable parts", async () => {
  const route = [
    { kind: "gate", id: "sun", controls: { coffers: 2 } },
    { kind: "gallery", id: "long", controls: { bays: 4 } },
    { kind: "gate", id: "moon", controls: { coffers: 5 } },
    { kind: "gallery", id: "short", controls: { bays: 2 } },
  ] as const;
  const r = await buildTheed({}, route);
  const [a, b] = r.model.mechanisms?.controls ?? [];
  expect(r.plan.joints).toHaveLength(3);
  expect(a?.path).toEqual(["sun"]);
  expect(b?.path).toEqual(["moon"]);
  expect(a?.outputs.length).toBeLessThan(b?.outputs.length ?? 0);
  expect(r.plan.pieces[1]?.length).toBeGreaterThan(r.plan.pieces[3]?.length ?? 0);
  expect(() => planTheed({}, [...route, ...route])).toThrow();
  expect(() =>
    planTheed({}, [...route, { kind: "gate", id: "bad", controls: { width: 3 } }]),
  ).toThrow();
});

describe("Registered MB2 Theed", () => {
  it("loads the original before the illustrative alternative and captures all measured apertures", async () => {
    expect(theedCityCards[0]?.id).toBe("theed-city");
    expect(theedCityCards[1]?.id).toBe("theed-city-canal");
    const r = await buildOriginal();
    console.log("Registered plan, standard", r.facts, r.model.meshes.length);
    await assertValid(r);
    expect(r.plan.pieces).toHaveLength(9);
    expect(r.plan.joints).toHaveLength(15);
    expect(r.model.mechanisms?.controls).toHaveLength(15);
    expect(r.model.meshes.length).toBeLessThanOrEqual(24);
    expect(r.facts.Triangles).toBeLessThan(budget.maxTriangles);
    const [door] = r.plan.sockets;
    expect(door?.at).toEqual(survey(6484, 288, -2254).at);
    for (const g of r.model.meshes) {
      expect(g.positions.every(Number.isFinite)).toBe(true);
      expect(g.normals?.every(Number.isFinite)).toBe(true);
      expect(g.indices.length % 3).toBe(0);
      expect(g.surfaces?.reduce((a, b) => a + b.indexCount, 0)).toBe(g.indices.length);
    }
  }, 12000);
  it("does not relocate a threshold or alter structural contacts for LOD, seed or geometry quality", async () => {
    const a = await buildOriginal({ lod: 2, seed: 0 }, "eco"),
      b = await buildOriginal({ lod: 0, seed: 4055 }, "ultra");
    console.log("Registered plan, far/near", a.facts, b.facts);
    expect(a.plan.sockets).toEqual(b.plan.sockets);
    expect(a.construction.colliders).toEqual(b.construction.colliders);
    expect(a.facts.Triangles).toBeLessThan(b.facts.Triangles);
  }, 15000);
});
/** Round-trip test through actual emitted triangles. Sample a short
 * body-width corridor through each portal, not just its declared extent.
 * This catches a large misplaced head, sill, apron or invisible partition.
 * It is intentionally stricter than comparing the site silhouettes. */
function inspectPassage(
  soup: Float32Array,
  at: readonly number[],
  yaw: number,
  depth: number,
  width: number,
) {
  const ox = Number(at[0]),
    oy = Number(at[1]),
    oz = Number(at[2]);
  const X = Math.sin(yaw),
    Z = Math.cos(yaw),
    run = depth / 2 + 0.17;
  const lane = Math.min(0.26, width * 0.18);
  const supported = new Set<number>(),
    blocked = new Set<number>();
  for (let i = 0; i < soup.length; i += 9) {
    const a = Number(soup[i]) - ox,
      b = Number(soup[i + 1]) - oy,
      c = Number(soup[i + 2]) - oz;
    const d = Number(soup[i + 3]) - ox,
      e = Number(soup[i + 4]) - oy,
      f = Number(soup[i + 5]) - oz;
    const g = Number(soup[i + 6]) - ox,
      h = Number(soup[i + 7]) - oy,
      j = Number(soup[i + 8]) - oz;
    if (
      Math.min(a, d, g) > run + lane ||
      Math.max(a, d, g) < -run - lane ||
      Math.min(c, f, j) > run + lane ||
      Math.max(c, f, j) < -run - lane ||
      Math.min(b, e, h) > 1.86 ||
      Math.max(b, e, h) < -0.21
    )
      continue;
    const u = d - a,
      v = e - b,
      w = f - c,
      p = g - a,
      q = h - b,
      r = j - c;
    for (const s of [-1, 0, 1]) {
      // Downward barycentric ray in XZ, tested on both sides of the seam.
      const det = u * r - p * w;
      if (det < -1e-7)
        for (const t of [-1, 1]) {
          const x = X * run * t + Z * s * lane - a,
            z = Z * run * t - X * s * lane - c;
          const U = (x * r - p * z) / det,
            V = (u * z - w * x) / det;
          if (
            U >= -0.00001 &&
            V >= -0.00001 &&
            U + V <= 1.00001 &&
            Math.abs(b + v * U + q * V) < 0.21
          )
            supported.add(s * 3 + t);
        }
      // Forward ray projected onto local lateral / vertical plane.
      const du = u * Z - w * X,
        dp = p * Z - r * X,
        D = du * q - dp * v;
      if (Math.abs(D) < 1e-7) continue;
      const x = s * lane - (a * Z - c * X);
      for (const y of [0.26, 0.87, 1.52, 1.79]) {
        const U = (x * q - dp * (y - b)) / D,
          V = (du * (y - b) - v * x) / D;
        if (U < 0 || V < 0 || U + V > 1) continue;
        if (Math.abs((a + u * U + p * V) * X + (c + w * U + r * V) * Z) <= run) blocked.add(i / 9);
      }
    }
  }
  return { supported: supported.size, blocked: blocked.size };
}
it("inspects actual support and clearance on both sides of every active aperture", async () => {
  const r = await buildOriginal({ lod: 2, door: 1 }, "eco");
  const diagnostics = thresholds.map((t) => ({
    id: t.name,
    ...inspectPassage(
      r.contact,
      survey(...t.center).at,
      (t.bearing * Math.PI) / 180,
      t.thickness / 40,
      t.clear / 40,
    ),
  }));
  const blocked = diagnostics.filter((g) => g.blocked || g.supported < 6);
  console.log("Portal clearance", diagnostics.length, blocked);
  expect(blocked).toEqual([]);
}, 12000);

it("keeps active hill supports, surveyed hall closure and live mineral response", async () => {
  const r = await buildOriginal();
  const names = new Set(r.construction.parts.map((p) => String(p.id)));
  expect(names.has("terminal.stile")).toBe(true);
  expect(names.has("western.apron")).toBe(true);
  expect(names.has("southWest.core")).toBe(true);
  const stocks = r.model.meshes.filter((m) => m.surfaceMap);
  expect(stocks).toHaveLength(3);
  for (const m of stocks) {
    const t = m.surfaceMap;
    if (!t) throw new Error("No pigment response");
    expect(t.rgba.length).toBe(t.width * t.height * 4);
    expect(t.uv.length).toBe((m.positions.length / 3) * 2);
    expect(t.uv.every(Number.isFinite)).toBe(true);
    expect(t.repeatV).toBe(true);
    expect(t.emissionMask).toBeUndefined();
    expect(t.alpha).toBeUndefined();
    const grey = t.rgba.filter((_, i) => i % 4 === 0);
    expect(new Set(grey).size).toBeGreaterThan(8);
  }
  const clear = await buildOriginal({ grit: 0 });
  expect(clear.model.meshes.every((m) => !m.surfaceMap)).toBe(true);
  expect(clear.construction.colliders).toEqual(r.construction.colliders);
}, 12000);

it("rounds the Near court without changing controls or the mobile collision cage", async () => {
  const a = await buildOriginal({ lod: 2 }, "eco");
  expect(a.facts.Triangles).toBe(142650);
  for (const q of ["high", "ultra"] as const) {
    const b = await buildOriginal({ lod: 0 }, q);
    expect(b.construction.colliders).toEqual(a.construction.colliders);
    expect(b.plan.sockets).toEqual(a.plan.sockets);
    expect(b.model.meshes).toHaveLength(16);
    const parts = b.construction.parts.map((v) => String(v.id));
    expect(parts.filter((n) => n.endsWith(".soffit") && n.startsWith("basins.drum"))).toHaveLength(
      16,
    );
    expect(parts.filter((n) => n.includes(".obelisk") && n.endsWith(".hood"))).toHaveLength(9);
    console.log("Registered refined", q, b.facts);
    if (q === "ultra") await assertValid(b);
  }
}, 20000);

it("checks the map budget even at both physical scales with every moving panel", async () => {
  for (const units of [30, 56]) {
    const a = await buildOriginal({ units, relief: 5, projection: 0.45, grit: 0 }, "ultra");
    console.log("Registered extreme", units, a.facts);
    expect(a.facts.Triangles).toBeLessThanOrEqual(budget.maxTriangles);
    expect(a.model.mechanisms?.controls).toHaveLength(15);
  }
}, 12000);
