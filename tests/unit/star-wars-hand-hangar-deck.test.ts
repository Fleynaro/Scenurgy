import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { checkedGalleryValues, type GalleryMesh } from "@scenurgy/asset-sdk";
import type { Socket } from "@scenurgy/levels-pack";
import cards from "@scenurgy/star-wars-pack/gallery";
import {
  buildHangarPiece,
  buildHangarDeck,
  planHangarDeck,
  verifyHangarDeck,
  flightBudget,
  defaultHangarLayout,
  deckDomains,
  type HangarDeckControls,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/main-hangar-deck";

/** Triangle iteration is intentionally independent of the generator's area
 * accounting. The projected determinant is positive for +Y top faces. */
function walk(
  meshes: readonly GalleryMesh[],
  probe?: (
    x: number,
    z: number,
    u: number,
    v: number,
    s: number,
    t: number,
    d: number,
    m: GalleryMesh,
    i: number,
  ) => void,
) {
  let area = 0,
    smallest = Infinity,
    largestY = 0;
  for (const m of meshes) {
    const { indices, positions } = m;
    for (let k = 1; k < positions.length; k += 3)
      largestY = Math.max(largestY, Math.abs(positions[k] ?? NaN));
    for (let i = 0; i < indices.length; i += 3) {
      const a = 3 * (indices[i] ?? NaN),
        b = 3 * (indices[i + 1] ?? NaN),
        c = 3 * (indices[i + 2] ?? NaN);
      const x = positions[a] ?? NaN,
        z = positions[a + 2] ?? NaN;
      const u = (positions[b] ?? NaN) - x,
        v = (positions[b + 2] ?? NaN) - z;
      const s = (positions[c] ?? NaN) - x,
        t = (positions[c + 2] ?? NaN) - z;
      const d = v * s - u * t;
      smallest = Math.min(smallest, d);
      area += d * 0.5;
      probe?.(x, z, u, v, s, t, d, m, i);
    }
  }
  if (!(smallest > 0 && largestY === 0))
    throw RangeError("Fold or crack in fitted deck: " + String(smallest));
  return area;
}
/** Negative-Y optical query. Test sample points deliberately avoid seams:
 * duplicates here mean overlapping painted sheets, not a shared edge. */
function hits(meshes: readonly GalleryMesh[], px: number, pz: number) {
  const found: string[] = [];
  walk(meshes, (x, z, u, v, s, t, d, m, i) => {
    const a = ((pz - z) * s - (px - x) * t) / d,
      b = ((px - x) * v - (pz - z) * u) / d;
    if (a < 0 || b < 0 || a + b > 1) return;
    const range = m.surfaces?.find((r) => i >= r.firstIndex && i < r.firstIndex + r.indexCount);
    if (!range) throw RangeError("Missing apron owner");
    found.push(range.slot);
  });
  return found;
}
const door: Socket = {
  via: "cross",
  width: 4.2,
  height: 3.8,
  at: [32, 0, 6.125],
  profile: "chamfer",
  yaw: 0,
};
const digest = (data: Float32Array | Uint8Array) => createHash("sha256").update(data).digest("hex");
const levels = [0, 1, 2] as const;
describe("Invisible Hand · flight deck stock and markings", () => {
  it("fits the full rectangle once, preserving the independent collider, bearing points and six pad centres", async () => {
    let last = Infinity,
      ports: string | undefined,
      d: string | undefined;
    for (const lod of levels) {
      const deck = await buildHangarDeck(lod);
      const survey = await verifyHangarDeck(deck);
      expect(survey.triangles).toBe(deck.facts.Triangles);
      expect(survey.triangles).toBeLessThan(last);
      last = survey.triangles;
      expect(deck.meshes.length).toBeLessThanOrEqual(8);
      expect(walk(deck.meshes)).toBeCloseTo(64 * 78, 3);
      expect(deck.contact).toEqual(
        new Float32Array([-32, 0, -39, -32, 0, 39, 32, 0, 39, -32, 0, -39, 32, 0, 39, 32, 0, -39]),
      );
      expect(deck.construction.colliders[0]).toMatchObject({
        shape: { kind: "mesh", digest: digest(deck.contact) },
      });
      d ??= digest(deck.contact);
      expect(digest(deck.contact)).toBe(d);
      const now = JSON.stringify([deck.ports, deck.construction.supports]);
      ports ??= now;
      expect(now).toBe(ports);
      expect(deck.plan.pads.map((p) => p.at)).toEqual(
        [-25, 0, 25].flatMap((z) => [
          [-16, 0, z],
          [16, 0, z],
        ]),
      );
      expect(deck.seat).toMatchObject({
        contract: "star-wars:main.deck-seat",
        version: 1,
        required: true,
        pose: { position: [0, 0, 0], rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2] },
      });
      for (const a of deck.mounts) {
        expect(a.port).toMatchObject({
          contract: "star-wars:hand.deckMount",
          version: 1,
          pose: { position: a.at },
        });
        expect(hits(deck.meshes, a.at[0] + 0.0273, a.at[2] - 0.0107)).toHaveLength(1);
        expect(
          deck.construction.supports.some((s) => s.id === "bearing." + a.id && s.loadNewtons > 0),
        ).toBe(true);
      }
    }
  });
  it("distinguishes individual optical hub, hazard stripe, enamel key and spine ownership", async () => {
    for (const lod of levels) {
      const { meshes, plan: p } = await buildHangarDeck(lod);
      expect(hits(meshes, 16.01, 0.0045)).toEqual(["pad.R1.hub.light"]);
      expect(hits(meshes, -16.02, 25.002)).toEqual(["pad.L2.hub.light"]);
      expect(hits(meshes, 16 + p.radius * 0.92, 0.001)).toEqual(["pad.R1.hazard.amber"]);
      expect(hits(meshes, 16 + p.radius * 0.69, 0.031)).toEqual(["pad.R1.key.0.ring"]);
      expect(hits(meshes, -p.trunk / 2 + 0.041, -24.2)).toEqual(["taxi.L.edge.ink"]);
      expect(hits(meshes, p.w + 0.003, 2.021)).toEqual([]);
    }
  });
  it("keeps side and end thresholds clear, including noncentral passage bearings", async () => {
    const layout = {
      ...defaultHangarLayout,
      sockets: [door, { ...door, via: "aft", at: [-3, 0, -39] as const, yaw: -Math.PI / 2 }],
    };
    const { plan, meshes } = await buildHangarDeck(1, {}, layout);
    const discarded = planHangarDeck().clusters.filter(
      (a) => !plan.clusters.some((b) => a.id === b.id),
    );
    expect(discarded.some((a) => a.id === "rack.R1b")).toBe(true);
    expect(plan.clusters.some((a) => a.id === "rack.L1b")).toBe(true);
    for (const x of [31.997, 31.741, 30.972])
      for (const dz of [-2.067, 0.031, 2.039])
        expect(hits(meshes, x, door.at[2] + dz)).toHaveLength(1);
    for (const a of [...plan.arms, ...plan.clusters]) {
      if (a.at[0] > 0)
        expect(Math.abs(a.at[2] - door.at[2])).toBeGreaterThan(door.width / 2 + a.clearRadius);
    }
  });
  it("maintains nonoverlapping relocation discs for asymmetric layouts and all berth counts", () => {
    for (const width of [46, 62.5, 94])
      for (const depth of [55, 74.125, 124])
        for (let rows = 1; rows <= 5; rows++) {
          const p = planHangarDeck(
            { rows, guardRatio: 0.08, trunkRatio: 0.23, padFill: 0.97 },
            { width, depth, sockets: [] },
          );
          expect(p.pads).toHaveLength(2 * rows);
          for (const [i, m] of p.mounts.entries()) {
            if (
              Math.abs(m.at[0]) + m.clearRadius > width / 2 ||
              Math.abs(m.at[2]) + m.clearRadius > depth / 2
            )
              throw Error(m.id + " outside stock");
            for (const b of p.mounts.slice(i + 1))
              if (Math.hypot(m.at[0] - b.at[0], m.at[2] - b.at[2]) < m.clearRadius + b.clearRadius)
                throw Error(m.id + " overlaps " + b.id);
          }
        }
  });
  it("rejects fractional counts, unknown channels, displaced or reversed thresholds", async () => {
    for (const edits of [
      { railRows: 1.5 },
      { rows: 0 },
      { tilePitch: Infinity },
      { panelSeed: 1.3 },
      { bogus: 0 },
    ]) {
      expect(() => planHangarDeck(edits as Partial<HangarDeckControls>)).toThrow();
    }
    for (const socket of [
      { ...door, yaw: Math.PI },
      { ...door, at: [32, 0.014, 0] as const },
      { ...door, at: [0, 0, 0] as const },
      { ...door, at: [32, 0, 38] as const },
    ]) {
      expect(() => planHangarDeck({}, { ...defaultHangarLayout, sockets: [socket] })).toThrow();
    }
    expect(() => planHangarDeck({}, { ...defaultHangarLayout, sockets: [door, door] })).toThrow();
    await expect(buildHangarPiece("lane", 0, {}, 3.99, 7)).rejects.toThrow();
    await expect(buildHangarDeck(3 as never)).rejects.toThrow();
  });
  it("survives the densest production-admitted grate and circular inlay load", async () => {
    const max = await buildHangarDeck(
      0,
      {
        rows: 5,
        railRows: 3,
        tilePitch: 3.5,
        repeatBias: 1,
        keyCount: 10,
        trunkRatio: 0.14,
        guardRatio: 0.08,
        whiteShare: 0.42,
      },
      { width: 94, depth: 124, sockets: [] },
    );
    expect(max.facts.Bytes).toBeLessThan(flightBudget.maxBytes);
    expect(max.facts.Triangles).toBeLessThan(flightBudget.maxTriangles);
    expect(max.meshes.every((m) => m.positions.length / 3 <= 65535)).toBe(true);
    expect(walk(max.meshes)).toBeCloseTo(94 * 124, 3);
    expect((await verifyHangarDeck(max)).triangles).toBe(max.facts.Triangles);
  });
  it("retains exact panel corners and positive winding through skew, aspect and count extremes", async () => {
    const low = Object.fromEntries(Object.entries(deckDomains).map(([k, v]) => [k, v[0]]));
    const high = Object.fromEntries(Object.entries(deckDomains).map(([k, v]) => [k, v[1]]));
    for (const lod of levels)
      for (const c of [
        low,
        high,
        {
          keySweep: 0.75,
          keyCount: 7,
          keyWidth: 0.213,
          rotation: 37,
          bandWidth: 0.18,
          gapWidth: 0.17,
          keyReach: 0.25,
          hubRatio: 0.39,
          pinWidth: 0.022,
        },
      ]) {
        for (const [width, depth] of [
          [4, 54],
          [13.75, 13.75],
          [36, 4],
        ] as const) {
          const pad = await buildHangarPiece("pad", lod, { ...c, scuff: 0 }, width, depth);
          expect(walk(pad.meshes)).toBeCloseTo(width * depth, 4);
          expect(hits(pad.meshes, width * 0.499, depth * 0.498)).toEqual([
            "pad.sample.apron.slate",
          ]);
        }
      }
  });
  it.each(["pad", "lane"] as const)(
    "joins standalone %s stock end to end without changing its contact height",
    async (kind) => {
      let triangles = Infinity;
      for (const lod of levels) {
        const tile = await buildHangarPiece(kind, lod, {}, 12, 18);
        const proof = await verifyHangarDeck(tile);
        expect(proof.triangles).toBeLessThan(triangles);
        triangles = proof.triangles;
        expect(tile.ports.slice(0, 2).map((a) => a.pose)).toEqual([
          { position: [0, 0, -9], rotation: [0, 1, 0, 0] },
          { position: [0, 0, 9], rotation: [0, 0, 0, 1] },
        ]);
        expect(walk(tile.meshes)).toBeCloseTo(216, 4);
        expect(tile.mounts).toHaveLength(kind === "pad" ? 1 : 0);
      }
    },
  );
  it("shares grain within one physical build only, and survives a worker transfer", async () => {
    const baked = await buildHangarPiece("pad", 1, { panelSeed: 335 });
    const data = baked.meshes[0]?.surfaceMap?.rgba;
    if (!data) throw Error("Missing finish data");
    const expected = digest(data);
    expect(new Set(baked.meshes.map((m) => m.surfaceMap?.rgba)).size).toBe(1);
    structuredClone(data, { transfer: [data.buffer] });
    expect(data.byteLength).toBe(0);
    const next = async (panelSeed: number) =>
      (await buildHangarPiece("pad", 1, { panelSeed })).meshes[0]?.surfaceMap?.rgba;
    expect(digest((await next(335)) ?? new Uint8Array())).toBe(expected);
    expect(digest((await next(336)) ?? new Uint8Array())).not.toBe(expected);
    expect(
      (await buildHangarPiece("lane", 0, { scuff: 0 })).meshes.every((m) => !m.surfaceMap),
    ).toBe(true);
  });
  it("uses the same fitted components in all editable Models presets", async () => {
    const fitted = cards.filter((c) =>
      ["main-hangar-deck", "main-hangar-lane", "main-hangar-pad"].includes(c.id),
    );
    expect(fitted).toHaveLength(3);
    for (const card of fitted) {
      expect(card.presets.length).toBeGreaterThanOrEqual(3);
      for (const preset of card.presets) {
        const v = checkedGalleryValues(card, preset.values);
        for (const lod of levels) {
          const model = await card.build({ ...v, lod });
          expect(model).toHaveProperty("presentation","space");
          expect(walk(model.meshes)).toBeCloseTo(Number(v.width) * Number(v.depth), 3);
        }
      }
    }
  });
});
