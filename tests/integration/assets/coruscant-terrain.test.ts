import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { GallerySurfaceMapBudget, type GalleryMesh } from "@scenurgy/asset-sdk";
import {
  buildCityTerrain,
  cityTerrainGallery,
  type TerrainRequest,
} from "@scenurgy/star-wars-pack/city/terrain";
import { axisHit } from "./starship-probes";

const levels = [0, 1, 2] as const;
const plaza = { id: "civic", x: -619.5, z: 821, width: 723.25, depth: 357.5, y: 29 };
const site = {
  bounds: [2910, 3756],
  seed: 8711,
  baseY: -178,
  coverage: 259,
  pads: [plaza, { id: "exchange", x: 543, z: -259, width: 108, depth: 197, y: -8 }],
  avenues: [
    { id: "beam", bearing: 23, offset: -164, width: 102 },
    { id: "plane", bearing: -49, offset: 193, width: 177 },
  ],
  spanInterval: 292,
  equipment: 0.64,
  slope: 0.13,
  lod: 0,
} as const satisfies TerrainRequest;

/** Keep lighting out of the hash but include exact PBR stock and triangle
 * ownership, so changing the circuit cannot conceal a new roof surface.
 * @param meshes - Renderer input. */
function materialDigest(meshes: readonly GalleryMesh[]) {
  const hash = createHash("sha256"),
    seen = new Set<Uint8Array>();
  for (const m of meshes) {
    hash.update(JSON.stringify([m.material, m.color, m.roughness, m.metallic, m.surfaces]));
    hash.update(m.positions).update(m.indices);
    if (m.normals) hash.update(m.normals);
    if (m.surfaceMap) {
      hash.update(m.surfaceMap.uv);
      if (!seen.has(m.surfaceMap.rgba)) hash.update(m.surfaceMap.rgba);
      seen.add(m.surfaceMap.rgba);
    }
  }
  return hash.digest("hex");
}

/** @param meshes - Actual transient Gallery buffers.
 * @returns Indexed triangle count. Fail early on any detached part, inward
 * winding or unaccounted vertex range rather than sampling just one model. */
function verify(meshes: readonly GalleryMesh[]) {
  let triangles = 0,
    bytes = 0;
  const stock = new GallerySurfaceMapBudget();
  const slots = new Set<string>();
  for (const m of meshes) {
    const { positions: p, normals: n, indices: t } = m;
    if (
      !n ||
      !m.surfaces ||
      !p.length ||
      n.length !== p.length ||
      !p.every(Number.isFinite) ||
      !n.every(Number.isFinite)
    )
      throw Error("Invalid stock: " + m.material);
    let cursor = 0;
    for (const r of m.surfaces) {
      if (
        r.firstIndex !== cursor ||
        r.indexCount % 3 ||
        !r.indexCount ||
        slots.has(r.slot) ||
        !r.slot.startsWith(r.part + ".")
      )
        throw Error("Invalid picking span: " + r.slot);
      slots.add(r.slot);
      cursor += r.indexCount;
    }
    expect(cursor).toBe(t.length);
    for (let i = 0; i < t.length; i += 3) {
      const a = (t[i] ?? NaN) * 3,
        b = (t[i + 1] ?? NaN) * 3,
        c = (t[i + 2] ?? NaN) * 3;
      const dx = (p[b] ?? NaN) - (p[a] ?? NaN),
        dy = (p[b + 1] ?? NaN) - (p[a + 1] ?? NaN),
        dz = (p[b + 2] ?? NaN) - (p[a + 2] ?? NaN);
      const u = (p[c] ?? NaN) - (p[a] ?? NaN),
        v = (p[c + 1] ?? NaN) - (p[a + 1] ?? NaN),
        w = (p[c + 2] ?? NaN) - (p[a + 2] ?? NaN);
      const dot =
        (dy * w - dz * v) * (n[a] ?? NaN) +
        (dz * u - dx * w) * (n[a + 1] ?? NaN) +
        (dx * v - dy * u) * (n[a + 2] ?? NaN);
      if (!(dot > 1e-8))
        throw Error("Degenerate or reversed triangle in " + m.material + " at index " + String(i));
    }
    triangles += t.length / 3;
    bytes += p.byteLength + n.byteLength + t.byteLength + stock.bytes(m.surfaceMap, p.length / 3);
  }
  expect(bytes).toBeLessThan(8 * 1024 * 1024);
  expect(meshes.length).toBeLessThanOrEqual(11);
  return triangles;
}

it("retains the exact flat tower reservations across lighting, detail and skewed cuts", () => {
  for (const lod of levels) {
    const model = buildCityTerrain({ ...site, lod });
    const draws = model.meshes.flatMap(
      (mesh) =>
        mesh.surfaces?.map((range) => ({
          mesh,
          range,
          part: range.part,
          appearance: mesh.material,
        })) ?? [],
    );
    for (const p of site.pads) {
      expect(model.padById(p.id)).toEqual(p);
      for (const corner of [-0.499, 0, 0.499]) {
        const x = p.x + corner * p.width,
          z = p.z - corner * p.depth;
        const hit = axisHit(draws, x, z, 1, 1);
        expect(hit?.part).toBe("city.land.pad." + p.id + ".plaza");
        expect(hit?.height).toBeCloseTo(p.y, 5);
        expect(model.heightAt(x, z)).toBeCloseTo(p.y, 5);
      }
    }
    expect(model.heightAt(-3000, 100)).toBeUndefined();
    expect(model.padById("absent")).toBeUndefined();
  }
});

it("matches each oblique crossing to two real terrace edges and interpolates its slope", () => {
  const demo = buildCityTerrain(site);
  expect(demo.spans.length).toBeGreaterThan(5);
  for (const lod of levels) {
    const top = buildCityTerrain({ ...site, lod });
    expect(top.spans).toEqual(demo.spans);
    const decks = new Map(top.terraces.map((d) => [d.id, d]));
    for (const s of top.spans) {
      const [[x, z], [u, v]] = s.ends;
      const [a, b] = s.levels;
      for (const k of [0, 1] as const) {
        const deck = decks.get(s.banks[k]);
        expect(deck?.y).toBe(s.levels[k]);
        const [px, pz] = s.ends[k];
        // Measure perpendicular distance to a finite boundary independently
        // of the section/crossing code, not just its centreline.
        const onEdge = deck?.ring.some(([cx, cz], i) => {
          const prev = deck.ring.at(i - 1);
          if (!prev) return false;
          const dx = prev[0] - cx,
            dz = prev[1] - cz;
          const t = ((px - cx) * dx + (pz - cz) * dz) / (dx * dx + dz * dz);
          return t >= 0 && t <= 1 && Math.hypot(px - cx - t * dx, pz - cz - t * dz) < 1e-5;
        });
        expect(onEdge).toBe(true);
        expect(top.heightAt(px, pz)).toBeCloseTo(s.levels[k], 2);
      }
      expect(top.heightAt((x + u) / 2, (z + v) / 2)).toBeCloseTo((a + b) / 2, 3);
    }
  }
});

it("lights only optical strips and beacons; never repaints cladding or moves addresses", () => {
  const a = buildCityTerrain({ ...site, power: 0 });
  const b = buildCityTerrain({ ...site, power: 1 });
  expect(materialDigest(a.meshes)).toBe(materialDigest(b.meshes));
  expect(a.meshes.some((m) => m.emission)).toBe(false);
  expect(
    b.meshes
      .filter((m) => m.emission)
      .map((m) => m.material)
      .sort(),
  ).toEqual(["city.land.beacon", "city.land.line"]);
  expect(materialDigest(buildCityTerrain({ ...site, seed: 8 }).meshes)).not.toBe(
    materialDigest(a.meshes),
  );
});

it("admits every standalone example through the card and drops real work at each tier", async () => {
  for (const { values } of cityTerrainGallery.presets) {
    let budget = 45000;
    for (const lod of levels) {
      const model = await cityTerrainGallery.build({ ...values, lod });
      const count = verify(model.meshes);
      expect(count).toBeLessThan(budget);
      budget = count;
    }
  }
});

it("supports an unbroken, machinery-free land sheet as well as independently disconnected cuts", () => {
  const bare = buildCityTerrain({ ...site, pads: [], equipment: 0, avenues: [] });
  expect(bare.spans).toHaveLength(0);
  expect(bare.meshes.some((m) => m.surfaces?.some((r) => r.part.includes(".intake.")))).toBe(false);
  const isolated = buildCityTerrain({ ...site, spanInterval: 0 });
  expect(isolated.spans).toHaveLength(0);
  expect(isolated.terraces).toEqual(buildCityTerrain(site).terraces);
});

it("rejects contradictory and over-budget surveys before geometry allocation", () => {
  for (const bad of [
    { pads: [plaza, { ...plaza, id: "overlap" }] },
    { pads: [plaza, { ...plaza, x: 1000 }] },
    { pads: [{ ...plaza, x: 2900 }] },
    { pads: [{ ...plaza, y: -179 }] },
    { baseY: NaN },
    { seed: 0.5 },
    { spanInterval: 1 },
    { coverage: 821 },
    { slope: 1 },
    { power: -1 },
    { avenues: [{ ...site.avenues[0], width: 0 }] },
  ])
    expect(() => buildCityTerrain({ ...site, ...bad })).toThrow(RangeError);
});
