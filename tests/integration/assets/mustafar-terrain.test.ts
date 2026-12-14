import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { validateBuiltAsset, type GeometryBatch } from "@scenurgy/asset-sdk";
import { canonicalHash, parseLocalId, parseSymbol, type Vec3 } from "@scenurgy/contracts";
import {
  bankSocket,
  buildTerrain,
  terrainCards,
  terrainSymbols,
  type TerrainParams,
  type TerrainOccurrence,
} from "@scenurgy/star-wars-pack/levels/mustafar/terrain";
import { blocked } from "./triangle-contact-fixture";
const hash = (v: Float32Array | Uint8Array) => createHash("sha256").update(v).digest("hex");
const up: Vec3 = [0, 1, 0];
const levels = [0, 1, 2] as const;
/** Independent common SDK validation: a self-declared triangle counter
 * cannot catch reversed winding, a missing slot or duplicate part ID. */
async function audit(t: TerrainOccurrence, lod: number) {
  const geometry = t.meshes.map((m, i): GeometryBatch => {
    if (!m.normals || !m.surfaces) throw Error("Missing semantic or normal stream");
    return {
      id: parseLocalId("batch" + String(i), ""),
      positions: m.positions,
      normals: m.normals,
      indices: m.indices,
      surfaces: m.surfaces,
      mapping: m.surfaceMap
        ? { kind: "uv0", uv: m.surfaceMap.uv }
        : { kind: "triplanar", metresPerUnit: 1 },
    };
  });
  const catalog = await canonicalHash(terrainSymbols);
  const data = {
    provider: parseSymbol("star-wars:mustafar.terrain.resident", ""),
    catalog,
    dependencyFingerprint: catalog,
    packageDigest: catalog,
    recipeVersion: 1,
    construction: t.construction,
  };
  const digest = await canonicalHash(["scenurgy.recipe.v1", data]);
  return validateBuiltAsset(
    { ...data, digest },
    { schemaVersion: 1, recipe: digest, level: lod, geometry },
  );
}
const held: Partial<TerrainParams>[] = [
  {
    width: 34,
    meander: 0,
    turbulence: 0,
    erosion: 0,
    lavaDrop: 6,
    relief: 0.6,
    flowHeat: 0,
    rockSeed: 65535,
    falls: 12,
  },
  {
    width: 44,
    meander: 1,
    turbulence: 1,
    erosion: 1,
    lavaDrop: 24,
    relief: 1.6,
    rockSeed: 1,
    falls: 38,
  },
  { width: 36.75, lavaDrop: 9.25, relief: 1.1, rockSeed: 1696, crust: 0.42, falls: 21.5 },
];
it("preserves the real basalt passage and a non-solid channel under the collector", async () => {
  const [x, y, z] = bankSocket.at;
  for (const p of [{}, ...held]) {
    const drop = p.lavaDrop ?? 11;
    const contacts = new Set<string>(),
      hazards = new Set<string>();
    let triangles = 16000;
    for (const lod of levels) {
      const t = await buildTerrain(lod, p, "eco");
      const report = await audit(t, lod);
      expect(report.triangles).toBeLessThan(triangles);
      triangles = report.triangles;
      expect(t.meshes).toHaveLength(5);
      expect(t.construction.attachments[0]?.pose.position).toEqual(bankSocket.at);
      expect(t.construction.supports[0]?.part).toBe("gorge.bank.landing");
      contacts.add(hash(t.contact));
      hazards.add(hash(t.hazard));
      const solid = [{ positions: t.contact }],
        wet = [{ positions: t.hazard }];
      for (const dx of [-1.59, 0, 1.59]) {
        for (const dz of [0.03, 5.91, 11.86]) {
          const at: Vec3 = [x + dx, y, z + dz];
          expect(blocked(solid, at, up, 0.002) && blocked(t.meshes, at, up, 0.002)).toBe(true);
          expect(blocked(wet, at, up, 80)).toBe(false);
          expect(blocked(t.meshes, [at[0], y + 1.5, at[2]], up, 1.48)).toBe(false);
        }
      }
      for (const px of [20.5, 36, 48, 58.5]) {
        expect(blocked(wet, [px, -drop, 0.3], up, 0.31)).toBe(true);
        expect(blocked(solid, [px, -drop, 0.3], up, 80)).toBe(false);
      }
      // The bottom of the stepped channel is lower than the deck approach.
      expect(blocked(wet, [26, -drop - (p.falls ?? 29), 107], up, 0.31)).toBe(true);
    }
    expect(contacts.size).toBe(1);
    expect(hazards.size).toBe(1);
  }
});
it("uses one emission chart per tier and the same surfaces across independent look settings", async () => {
  const card = terrainCards[0],
    values = card?.presets[0]?.values;
  if (!card?.buildInspection || !values) throw Error("Missing terrain inspection");
  const geometry = new Set<string>(),
    maps = new Set<string>();
  for (const q of ["eco", "standard", "hd", "ultra"] as const) {
    const result = await card.buildInspection(values, q);
    geometry.add(result.meshes.map((m) => hash(m.positions)).join("/"));
    const sources = result.meshes.flatMap((m) =>
      m.surfaceMap?.emissionMask ? [m.surfaceMap] : [],
    );
    const stone = result.meshes.flatMap((m) =>
      m.surfaceMap && !m.surfaceMap.emissionMask ? [m.surfaceMap] : [],
    );
    expect(stone).toHaveLength(q === "eco" ? 0 : 2);
    if (q !== "eco") {
      expect(stone[0]?.rgba).toBe(stone[1]?.rgba);
      expect(stone[0]?.rgba).not.toBe(sources[0]?.rgba);
      expect(stone[0]?.width).toBe({ standard: 64, hd: 128, ultra: 256 }[q]);
    }
    expect(sources).toHaveLength(2);
    expect(sources[0]?.rgba).toBe(sources[1]?.rgba);
    const tile = sources[0];
    if (!tile) throw Error("Missing lava map");
    maps.add(hash(tile.rgba));
    expect(tile.emissionMask).toBe(true);
    expect(tile.alpha).toBeUndefined();
    expect(result.stage?.lights).toHaveLength(2);
    expect(
      result.meshes.filter((m) => m.stock === "stone").every((m) => m.emission === undefined),
    ).toBe(true);
  }
  expect(geometry.size).toBe(1);
  expect(maps.size).toBe(4);
});
it("rejects unbounded, nonfinite and off-grid input before building", async () => {
  for (const invalid of [{ rockSeed: 0 }, { width: 37.33 }, { flowHeat: NaN }, { lavaDrop: 25 }])
    await expect(buildTerrain(0, invalid)).rejects.toThrow();
});
/** Boundary cancellation is stricter than comparing scalar heights. A
 * duplicate sheet, full-width lava plane or loose T-junction produces an
 * unpaired edge in the interior. Verify both the renderer and survey. */
function conforming(
  parts: readonly { positions: Float32Array; indices?: Uint16Array | Uint32Array }[],
) {
  const unmatched = new Set<string>();
  for (const { positions, indices } of parts) {
    const end = indices?.length ?? positions.length / 3;
    const vertex = (i: number) => {
      const n = 3 * (indices?.[i] ?? i);
      return [positions[n] ?? NaN, positions[n + 1] ?? NaN, positions[n + 2] ?? NaN] as const;
    };
    for (let k = 0; k < end; k += 3)
      for (let j = 0; j < 3; j++) {
        const a = vertex(k + j),
          b = vertex(k + ((j + 1) % 3));
        if ((a[0] === b[0] && Math.abs(a[0]) === 90) || (a[2] === b[2] && Math.abs(a[2]) === 120))
          continue;
        const ab = a.join(",") + "/" + b.join(","),
          ba = b.join(",") + "/" + a.join(",");
        if (unmatched.has(ab)) throw Error("Duplicate facing edge in gorge");
        if (!unmatched.delete(ba)) unmatched.add(ab);
      }
  }
  expect(unmatched.size).toBe(0);
}
it("closes exposed shoreline joins, tributaries and split falls without a hidden base plane", async () => {
  for (const lod of levels) {
    const t = await buildTerrain(lod, { rockSeed: 2148, width: 44, relief: 1.55 }, "eco");
    conforming(t.meshes);
    if (!lod) conforming([{ positions: t.contact }, { positions: t.hazard }]);
  }
});

/** Resolve actual material-major index ranges under a vertical optical
 * probe. This does not rely on render order, the provider's description,
 * or a nearest box that would cover most of the channel. */
function owners(t: TerrainOccurrence, x: number, z: number) {
  const found = new Set<string>();
  for (const m of t.meshes)
    for (const range of m.surfaces ?? []) {
      const { firstIndex, indexCount } = range;
      const indices = m.indices.subarray(firstIndex, firstIndex + indexCount);
      if (blocked([{ positions: m.positions, indices }], [x, 0, z], up, 125))
        found.add(String(range.part));
    }
  return [...found];
}

it("maintains observed owners and keeps the complete deck/collector envelope open", async () => {
  for (const lod of levels) {
    const t = await buildTerrain(lod, {}, "eco");
    for (const [x, z, id] of [
      [6, 51.9, "bank.landing"],
      [35.7, 85.3, "tongue.island"],
      [26.3, 98.5, "west.cascade"],
      [49.6, 98.5, "east.cascade"],
      [63.4, -86.2, "tributary0.feeder"],
      [63.4, -21.5, "tributary1.feeder"],
      [63.4, 34.25, "tributary2.feeder"],
      [-50.4, -10.75, "mineVent.feeder"],
      [3.8, 70.21, "bankVent.feeder"],
      [63.4, 0.75, "east.shore"],
      [52.48, 0.17, "east.stream"],
      [-68.1, 4.1, "west.ridge"],
    ] as const)
      expect(owners(t, x, z)).toEqual(["gorge." + id]);
    // y = 47.65 ± 50 ⇒ no basalt, stair or ignition strip may enter
    // the facility reservation at or above −2.35 m.
    for (const x of [-22, -6, 0, 8.3, 13.67, 22])
      for (const z of [-90, -64, -20, 4, 18, 30, 40]) {
        expect(blocked(t.meshes, [x, 47.65, z], up, 50)).toBe(false);
        expect(blocked([{ positions: t.contact }], [x, 47.65, z], up, 50)).toBe(false);
      }
  }
});

it("replays an unlisted recipe and does not retain transferred buffers", async () => {
  const shape = async () => {
    const t = await buildTerrain(1, { rockSeed: 5128, width: 39.5, meander: 0.23 }, "standard");
    const by = t.meshes.map((m) => [hash(m.positions), m.surfaceMap && hash(m.surfaceMap.rgba)]);
    const digest = await canonicalHash(t.construction);
    // Mirror a worker transfer. A cache of previously sent tile buffers
    // would return an empty backing store the second time.
    const buf = t.meshes.find((m) => m.surfaceMap)?.surfaceMap?.rgba.buffer;
    if (buf instanceof ArrayBuffer) structuredClone(buf, { transfer: [buf] });
    return { by, digest };
  };
  expect(await shape()).toEqual(await shape());
});

/** Both banks are real terrain, not two disconnected pads. Probe each
 * interior and its boundary in the new assembly's frame. @returns No
 * visible or collision triangle above −2.5 m under the plant/causeway. */
it("cuts the accessible west apron and the extraction shelf clear at every optical grade", async () => {
  const boundary = [
    { x: [-25, -14, -1, 0], z: [-100, -94, -63, -38, 0, 39.95, 40] },
    { x: [42, 48, 55, 60, 65, 71, 74], z: [-60, -55, -39, -21, 3, 18, 34, 55] },
  ];
  for (const edits of [{}, ...held]) {
    for (const lod of levels) {
      const t = await buildTerrain(lod, edits, "eco");
      for (const patch of boundary)
        for (const x of patch.x)
          for (const z of patch.z) {
            const point: Vec3 = [x, 47.5, z];
            expect(blocked(t.meshes, point, up, 50)).toBe(false);
            if (lod === 1) {
              expect(
                blocked([{ positions: t.contact }, { positions: t.hazard }], point, up, 50),
              ).toBe(false);
              // At the outside of each cut an actual dry foothold remains.
              if (x === -25 || (x === 74 && z !== -21 && z !== 34))
                expect(blocked([{ positions: t.contact }], [x, 0, z], up, 32)).toBe(true);
            }
          }
    }
  }
});

/** An absolute-X cross-shore projection doubles back at the basalt fork.
 * Signed projected area must be retained on every face, not just on
 * average; one folded UV triangle produces a conspicuous stretched stripe. */
it("unwraps the dry divide continuously over both sides of the river axis", async () => {
  for (const lod of levels) {
    const pitch = 4.25;
    const terrain = await buildTerrain(lod, { veinPitch: pitch, falls: 38 }, "standard");
    let faces = 0;
    for (const mesh of terrain.meshes) {
      if (!mesh.surfaceMap) continue;
      const {
        positions,
        indices,
        surfaceMap: { uv },
      } = mesh;
      for (const s of mesh.surfaces ?? []) {
        if (s.part !== "gorge.tongue.island") continue;
        const area = (a: Float32Array, k: number, stride: number) => {
          const i = stride * (indices[k] ?? NaN),
            j = stride * (indices[k + 1] ?? NaN),
            l = stride * (indices[k + 2] ?? NaN);
          const u = (v: number) => a[v] ?? NaN;
          const w = (v: number) => a[v + stride - 1] ?? NaN;
          return (u(j) - u(i)) * (w(l) - w(i)) - (w(j) - w(i)) * (u(l) - u(i));
        };
        for (let k = s.firstIndex; k < s.firstIndex + s.indexCount; k += 3) {
          const ratio = (pitch ** 2 * area(uv, k, 2)) / area(positions, k, 3);
          // Flat projection preserves area. Crossing the four-metre lip
          // increases the chart run by sqrt(4²+(0.26×38)²)/4 ≈ 2.66.
          expect(ratio).toBeGreaterThan(0.999);
          expect(ratio).toBeLessThan(2.67);
          faces++;
        }
      }
    }
    expect(faces).toBe(112 / 2 ** lod);
  }
});
