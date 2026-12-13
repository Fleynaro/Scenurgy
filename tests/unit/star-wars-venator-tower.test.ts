import { describe, expect, it } from "vitest";
import {
  assetRecipeLimits,
  checkedGalleryValues,
  validateBuiltAsset,
  type GeometryBatch,
  type GalleryMesh,
} from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol, canonicalHash } from "@scenurgy/contracts";
import { baseFinish, matchPassageEndpoint, type Run } from "@scenurgy/levels-pack";
import {
  buildVenatorBridge,
  venatorBridgeCards,
  venatorBridgeSymbols,
  venatorBridgeFields,
} from "@scenurgy/star-wars-pack/levels/venator/bridge";
import {
  buildVenatorLift,
  venatorLiftCards,
  venatorLiftSymbols,
} from "@scenurgy/star-wars-pack/levels/venator/lift";
const levels = [0, 1, 2] as const;
const bytes = (s: Float32Array | Uint8Array) => Buffer.from(s.buffer, s.byteOffset, s.byteLength);
type Resident = Awaited<ReturnType<typeof buildVenatorBridge | typeof buildVenatorLift>>;

/** Independent projected ray test. Barycentric coordinates resolve Z for
 * fixed XY (visibility/obstructions) or Y at ZX (floor support), testing
 * actual indexed optical triangles and the separate unindexed contact soup. */
function probe(source: readonly GalleryMesh[] | Float32Array, axis: 1 | 2, u: number, v: number) {
  const hits: { at: number; owner: string }[] = [];
  function scan(p: Float32Array, m?: GalleryMesh) {
    const count = m?.indices.length ?? p.length / 3;
    for (let i = 0; i < count; i += 3) {
      const value = (offset: number, a: number) =>
        p[3 * (m?.indices[i + offset] ?? i + offset) + ((axis + a) % 3)] ?? NaN;
      const x = value(0, 1),
        y = value(0, 2);
      const dx = value(1, 1) - x,
        dy = value(1, 2) - y,
        ex = value(2, 1) - x,
        ey = value(2, 2) - y;
      const det = dx * ey - dy * ex;
      if (Math.abs(det) < 1e-10) continue;
      const a = ((u - x) * ey - (v - y) * ex) / det,
        b = ((v - y) * dx - (u - x) * dy) / det;
      if (a < -1e-7 || b < -1e-7 || a + b > 1 + 1e-7) continue;
      const at = (1 - a - b) * value(0, 0) + a * value(1, 0) + b * value(2, 0);
      const owner =
        m?.surfaces?.find((r) => i >= r.firstIndex && i < r.firstIndex + r.indexCount)?.part ??
        "solid";
      hits.push({ at, owner });
    }
  }
  if (source instanceof Float32Array) scan(source);
  else for (const draw of source) scan(draw.positions, draw);
  return hits.sort((a, b) => a.at - b.at);
}
/** Validate public records against the SDK, not the writer's order. Keys are
 * fixture-only; no addition to a historical World installation is implied. */
async function audit(r: Resident) {
  const c = r.construction;
  const root = c.parts.find((p) => !p.parent);
  if (!root) throw Error("Missing root");
  const vocabulary = new Set([...venatorBridgeSymbols, ...venatorLiftSymbols].map((s) => s.id));
  expect(c.parts.every((p) => vocabulary.has(p.type))).toBe(true);
  expect(c.slots.every((p) => vocabulary.has(p.appearance))).toBe(true);
  const geometry = r.meshes.map((m, i): GeometryBatch => {
    if (!m.normals || !m.surfaces) throw Error("Missing witness geometry");
    return {
      id: parseLocalId("draw." + String(i), ""),
      positions: m.positions,
      normals: m.normals,
      indices: m.indices,
      surfaces: m.surfaces,
      mapping: m.surfaceMap
        ? { kind: "uv0", uv: m.surfaceMap.uv }
        : { kind: "triplanar", metresPerUnit: 1 },
    };
  });
  const catalog = await canonicalHash(["venator-tower:review"]);
  const data = {
    provider: parseSymbol("star-wars:venatorTower.resident", ""),
    outputType: root.type,
    catalog,
    dependencyFingerprint: catalog,
    packageDigest: catalog,
    recipeVersion: 1,
    construction: c,
  };
  const maxRecords = 11500;
  const digest = await canonicalHash(["scenurgy.recipe.v1", data], {
    ...assetRecipeLimits,
    maxBytes: maxRecords * 416,
    maxArrayItems: maxRecords,
    maxNodes: maxRecords * 24,
  });
  const result = validateBuiltAsset(
    { ...data, digest },
    { schemaVersion: 1, recipe: digest, level: r.facts.LOD, geometry },
    { maxRecords, maxTriangles: 55000, maxBytes: 5 * 1024 * 1024 },
  );
  expect(result.triangles).toBe(r.facts.Triangles);
}
describe("Venator command tower", () => {
  it("checks actual gallery controls and decreasing measured triangles for every preset", async () => {
    for (const card of [...venatorBridgeCards, ...venatorLiftCards])
      for (const preset of card.presets) {
        expect(checkedGalleryValues(card, preset.values)).toEqual(preset.values);
        let previous = Infinity;
        for (const lod of levels) {
          const model = await card.build({ ...preset.values, lod });
          const actual = model.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
          expect(actual).toBeGreaterThan(0);
          expect(actual).toBeLessThan(previous);
          previous = actual;
          expect(model.meshes.some((m) => !!m.surfaceMap)).toBe(lod < 2);
        }
      }
  });
  it.each(levels)(
    "validates hull apertures, SDK and independent landing probes at LOD %i",
    async (lod) => {
      const bridge = await buildVenatorBridge(lod);
      const lift = await buildVenatorLift(lod);
      await audit(bridge);
      await audit(lift);
      expect(bridge.entry.socket).toMatchObject({
        at: [0, 0, -11],
        yaw: -Math.PI / 2,
        width: 2.4,
        height: 2.8,
        profile: "square",
      });
      expect(lift.lower.socket.at).toEqual([0, 0, -3]);
      expect(lift.upper.socket.at).toEqual([0, 12, 3]);
      expect(bridge.construction.bounds.min[1]).toBeGreaterThanOrEqual(-2.6);
      expect(bridge.construction.bounds.max[1]).toBeCloseTo(4.6, 5);
      for (const source of [bridge.meshes, bridge.contact]) {
        for (const x of [-1.198, 0, 1.198])
          expect(probe(source, 2, x, 2.793).some((p) => p.at < -10)).toBe(false);
        expect(probe(source, 2, 1.203, 1.22).some((p) => p.at === -11)).toBe(true);
        expect(probe(source, 2, 0, 2.803).some((p) => p.at === -11)).toBe(true);
        // Panes stand behind the forward ring, not over an opaque ship proxy.
        const central = probe(source, 2, 0.163, 2.12).filter((p) => p.at >= 10.38);
        expect(central).toHaveLength(1);
        expect(central[0]?.at).toBeCloseTo(10.7, 5);
        if (!(source instanceof Float32Array))
          expect(central[0]?.owner).toBe("bridge.visor.bay.4.pane");
        for (let j = 0; j < 119; j++)
          expect(probe(source, 2, -9.99 + (19.98 * j) / 118, 1.67).some((p) => p.at > 10.379)).toBe(
            true,
          );
        // Floor probes are not based on the supplied bounds; an accidentally
        // full slab across either watch pit must cause this test to fail.
        for (const x of [-3.2, 0, 3.2]) {
          const deck = probe(source, 1, 3.1, x).filter((p) => p.at < 0.1);
          const expected = x === 0 ? 0 : -2.15;
          expect(deck.some((p) => Math.abs(p.at - expected) < 1e-5)).toBe(true);
          // LOD0 adds a 3.2 mm painted optical score on the exact axis,
          // never to the floor contact. Both surfaces must remain present.
          const crown =
            x === 0 && lod === 0 && !(source instanceof Float32Array) ? 0.0032 : expected;
          expect(deck.at(-1)?.at).toBeCloseTo(crown, 4);
        }
      }
    },
  );
  it("has one unblocked car, one solid landing and aligned supports on a tall unseen shaft", async () => {
    for (const parkedAt of ["lower", "upper"] as const) {
      const r = await buildVenatorLift(0, {
        parkedAt,
        rise: 213.37,
        width: 5.6,
        depth: 5.8,
        portalWidth: 3.2,
        sillDepth: 0.95,
        bandPitch: 1.5,
      });
      expect(r.transfer.stops.filter((s) => s.occupied)).toHaveLength(1);
      expect(r.construction.parts.filter((p) => p.id === "lift.car")).toHaveLength(1);
      expect(r.construction.parts.find((p) => p.id === "lift.car")?.pose).toEqual(
        r.transfer.carPose,
      );
      for (const s of r.transfer.stops)
        for (const source of [r.contact, r.meshes]) {
          const [, y, z] = s.socket.at;
          const hits = probe(source, 2, 0.01, y + 1.21).filter((p) => Math.sign(z) * p.at > 0);
          expect(hits.length === 0).toBe(s.occupied);
          if (!s.occupied) expect(hits.every((p) => Math.abs(p.at) < Math.abs(z))).toBe(true);
          for (const depth of [0, 0.01, 0.93, ...(s.occupied ? [1, 2.2] : [])])
            expect(
              probe(source, 1, z - Math.sign(z) * depth, 0.12).some(
                (p) => Math.abs(p.at - y) < 0.0001,
              ),
            ).toBe(true);
        }
    }
  });
  it("retains static facts across LOD, including off-preset widths and no plinth", async () => {
    const edits = {
      width: 18,
      depth: 23.4,
      panes: 11,
      chartPlinth: false,
      conduits: false,
      portalWidth: 2.75,
      splay: 0.25,
      frame: 0.14,
    };
    const old = await buildVenatorBridge(0, edits);
    const lift = await buildVenatorLift(0, { rise: 160.4 });
    expect(old.construction.parts.some((p) => p.id === "bridge.plinth")).toBe(false);
    for (const lod of levels) {
      const b = await buildVenatorBridge(lod, edits),
        l = await buildVenatorLift(lod, { rise: 160.4 });
      expect(bytes(old.contact).equals(bytes(b.contact))).toBe(true);
      expect(bytes(lift.contact).equals(bytes(l.contact))).toBe(true);
      expect(old.construction.attachments).toEqual(b.construction.attachments);
      expect(lift.construction.attachments).toEqual(l.construction.attachments);
      expect(b.construction.slots.filter((s) => s.optical.kind === "transmissive")).toHaveLength(
        11,
      );
    }
  });
  it("keeps incident light out of the material maps and makes the seed operative", async () => {
    const a = await buildVenatorBridge(1, { glow: 0 }),
      b = await buildVenatorBridge(1, { glow: 2.5 }),
      c = await buildVenatorBridge(1, { seed: 122 });
    const map = (r: Resident) => {
      const m = r.meshes.find((m) => m.surfaceMap)?.surfaceMap;
      if (!m) throw Error("Expected material swatch");
      return bytes(m.rgba);
    };
    expect(map(a).equals(map(b))).toBe(true);
    expect(map(a).equals(map(c))).toBe(false);
    expect(a.meshes.every((m) => !m.emission)).toBe(true);
    expect(b.meshes.filter((m) => m.emission).every((m) => !m.surfaceMap && !m.metallic)).toBe(
      true,
    );
  });
  it("validates mismatched Levels sockets, detached edits and adversarial combinations", async () => {
    const a = (await buildVenatorBridge(2)).entry.socket;
    const b = { ...a, at: [0, 0, -16] as const, yaw: Math.PI / 2 };
    const run: Run = {
      id: "link",
      from: "a",
      to: "b",
      a,
      b,
      turn: 0,
      length: 5,
      steps: 0,
      finish: baseFinish,
      door: "none",
      open: true,
    };
    expect(matchPassageEndpoint(a, run)).toBe(0);
    expect(() => matchPassageEndpoint({ ...a, profile: "round" }, run)).toThrow();
    expect(() => matchPassageEndpoint({ ...a, width: a.width + 0.1 }, run)).toThrow();
    await expect(buildVenatorLift(0, { rise: 2 })).rejects.toThrow();
    await expect(buildVenatorBridge(0, { panes: 6.25 })).rejects.toThrow();
    await expect(buildVenatorBridge(0, { sill: NaN })).rejects.toThrow();
    const max = Object.fromEntries(
      venatorBridgeFields.filter((f) => f.kind === "range").map((f) => [f.key, f.max]),
    );
    const r = await buildVenatorBridge(0, { ...max, deckPitch: 1.1 });
    expect(r.facts.Triangles).toBeLessThan(55000);
  });
});
