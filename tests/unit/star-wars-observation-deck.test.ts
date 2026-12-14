import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import { checkedGalleryValues, type GalleryMesh } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";
import {
  buildObservationDeck,
  buildDeckComponent,
  defaultDeckLayout,
  planObservationDeck,
  verifyObservationDeck,
  deckBudget,
  deckFootprint,
  type DeckComponent,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/kit";

function soup(meshes: readonly GalleryMesh[]) {
  const result = new Float32Array(meshes.reduce((n, m) => n + 3 * m.indices.length, 0));
  let i = 0;
  for (const m of meshes)
    for (const j of m.indices)
      for (let k = 0; k < 3; k++) result[i++] = m.positions[j * 3 + k] ?? NaN;
  return result;
}
/** An axis-aligned ray, computed in projection with barycentric weights.
 * @param normal - Axis along which to cast. @param a - First transverse
 * coordinate. @param b - Second coordinate. @returns Intersected planes.
 * Cyclic projections: normal Z -> X,Y; normal Y -> Z,X; normal X -> Y,Z. */
function hits(data: Float32Array, normal: number, a: number, b: number) {
  const xs: number[] = [],
    u = (normal + 1) % 3,
    v = (normal + 2) % 3;
  for (let j = 0; j < data.length; j += 9) {
    const x = data[j + u] ?? NaN,
      y = data[j + v] ?? NaN;
    const dx = (data[j + 3 + u] ?? NaN) - x,
      dy = (data[j + 3 + v] ?? NaN) - y;
    const rx = (data[j + 6 + u] ?? NaN) - x,
      ry = (data[j + 6 + v] ?? NaN) - y;
    const d = dx * ry - dy * rx;
    if (Math.abs(d) < 1e-11) continue;
    const p = ((a - x) * ry - (b - y) * rx) / d,
      q = ((b - y) * dx - (a - x) * dy) / d;
    if (p >= 0 && q >= 0 && p + q <= 1)
      xs.push(
        (1 - p - q) * (data[j + normal] ?? NaN) +
          p * (data[j + 3 + normal] ?? NaN) +
          q * (data[j + 6 + normal] ?? NaN),
      );
  }
  return xs;
}
const hash = (array: Float32Array) => createHash("sha256").update(array).digest("hex");
const floor = (surface: Float32Array, x: number, z: number) => Math.max(...hits(surface, 1, z, x));
describe("Observation deck assembly", () => {
  it("validates indexed surfaces, real construction and invariant contact at three detail levels", async () => {
    let digest: string | undefined,
      stable: string | undefined,
      last = Infinity;
    for (const lod of [0, 1, 2] as const) {
      const deck = await buildObservationDeck(lod);
      const checked = await verifyObservationDeck(deck);
      expect(checked.triangles).toBeLessThan(last);
      last = checked.triangles;
      expect(checked.triangles).toBe(deck.facts.Triangles);
      expect(checked.bytes).toBe(deck.facts["GPU bytes"]);
      const stamp = hash(deck.contact),
        frames = JSON.stringify([deck.ports, deck.construction.supports]);
      expect(stamp).toBe(digest ?? stamp);
      digest = stamp;
      expect(frames).toBe(stable ?? frames);
      stable = frames;
      expect(deck.construction.colliders[0]).toMatchObject({ shape: { kind: "mesh", digest } });
      const indexed = soup(deck.meshes);
      for (const m of Object.values(deck.mounts)) {
        expect(m.port.pose.position).toEqual(m.at);
        expect(m.port.contract).toBe("star-wars:hand.deckMount");
        for (const surface of [deck.contact, indexed]) {
          // Stay off the shared triangulation diagonal at a perfectly centred anchor.
          expect(floor(surface, m.at[0] + 0.0057, m.at[2] - 0.0021)).toBeCloseTo(m.at[1], 5);
        }
      }
    }
  });
  it("subtracts the real wells and does not bridge a lower contact with an invisible flat lid", async () => {
    const {
      contact,
      meshes,
      plan: p,
    } = await buildObservationDeck(0, { wellDepth: 0.19, padLift: 0.29, daisStep: 0.117 });
    for (const a of [contact, soup(meshes)]) {
      for (const [x, z, h] of [
        [1.8, 0.455, -0.19],
        [p.sx + 1.57, -1.27, -0.19],
        [p.sx + 0.18, -1.31, 0.29],
        [0.54, p.z + 4.37, 0.117],
        [1.83, p.z + 0.2, 0.234],
        [3.16, 0.602, 0],
      ] as const) {
        const planes = hits(a, 1, z, x);
        expect(planes).toHaveLength(1);
        expect(planes[0]).toBeCloseTo(h, 5);
      }
    }
  });
  it("keeps both stepped transfers passable under asymmetric entrance and uncommon dimensions", async () => {
    const l = {
      ...defaultDeckLayout,
      halfWidth: 14.7,
      shoulder: 3.75,
      bowRadius: 14.8,
      bays: 9,
      upperHeight: 2.87,
      aft: -16.55,
      portalX: -2.45,
    };
    const {
      contact,
      meshes,
      plan: p,
      threshold,
    } = await buildObservationDeck(
      1,
      { stairCount: 19, stairLength: 4.754, padOffset: 0.422, deckPitch: 1.489 },
      l,
    );
    expect(threshold.pose.position).toEqual([l.portalX, l.upperHeight, l.aft]);
    for (const a of [contact, soup(meshes)]) {
      for (const dx of [-2, 0, 2])
        expect(floor(a, l.portalX + dx, l.aft + 0.005)).toBeCloseTo(l.upperHeight, 5);
      for (const side of [-1, 1]) {
        const x = side * p.dx + 0.13;
        expect(floor(a, x, p.front - 0.015)).toBeCloseTo(l.upperHeight, 5);
        expect(floor(a, x, p.front + p.run + 0.015)).toBeCloseTo(0, 5);
        for (let i = 0; i < 19; i++)
          expect(floor(a, x, p.front + p.run * (1 - (i + 0.51) / 19))).toBeCloseTo(
            (l.upperHeight * (i + 1)) / 19,
            5,
          );
      }
    }
  });
  it("shares the window chord endpoints with the actual floor, even at a nonstandard bay count", async () => {
    const layout = { ...defaultDeckLayout, bays: 11, halfWidth: 18.85, bowRadius: 16.5 };
    const deck = await buildObservationDeck(2, {}, layout);
    const outline = deckFootprint(layout);
    expect(outline).toHaveLength(layout.bays + 3);
    for (let i = 2; i < outline.length - 1; i++) {
      const a = outline[i],
        b = outline[i + 1];
      if (!a || !b) throw Error("Missing bow chord");
      const x = 0.427 * a[0] + 0.573 * b[0],
        z = 0.427 * a[2] + 0.573 * b[2];
      expect(floor(deck.contact, x, z - 0.009)).toBeCloseTo(0, 5);
      expect(hits(deck.contact, 1, z + 0.009, x)).toHaveLength(0);
    }
  });
  it("rejects invalid sockets, non-finite channels and physically obstructed joins", () => {
    expect(() => planObservationDeck({ walkRows: 5.2 })).toThrow();
    expect(() => planObservationDeck({ padOffset: NaN })).toThrow();
    expect(() => planObservationDeck({ unknown: 1 } as never)).toThrow();
    for (const layout of [
      { portalX: 2.51 },
      { aft: 12 },
      { bays: 4 },
      { bays: 6 },
      { portalWidth: -2 },
    ]) {
      expect(() => planObservationDeck({}, { ...defaultDeckLayout, ...layout })).toThrow();
    }
    expect(() =>
      planObservationDeck(
        { upperDepth: 3.65, padLength: 2.82, padRadius: 1.39 },
        { ...defaultDeckLayout, aft: -11 },
      ),
    ).toThrow();
  });
  it("supports a high-density lane setting without per-slot draw calls or dropped owners", async () => {
    const c = {
      walkRows: 5,
      walkSlots: 54,
      walkBars: 10,
      padSlots: 36,
      deckPitch: 1.25,
      deckSeam: 0.006,
    };
    const first = await buildObservationDeck(0, c, {
      ...defaultDeckLayout,
      halfWidth: 21,
      bays: 11,
      aft: -18,
      bowRadius: 17,
      shoulder: 5,
    });
    expect(first.meshes.length).toBeLessThanOrEqual(10);
    expect(first.facts.Triangles).toBeLessThan(deckBudget.maxTriangles);
    expect(first.meshes.find((m) => m.material.endsWith(".blue"))?.indices.length).toBe(
      2 * 5 * 54 * 10 * 6,
    );
    await verifyObservationDeck(first);
  });
  for (const kind of ["runway", "station", "dais", "transfer"] as DeckComponent[]) {
    it("builds isolated " + kind + " stock with no phantom prop socket", async () => {
      let last = Infinity;
      for (const lod of [0, 1, 2] as const) {
        const part = await buildDeckComponent(kind, lod);
        await verifyObservationDeck(part);
        expect(part.sockets.length).toBe({ runway: 0, dais: 3, transfer: 0, station: 2 }[kind]);
        expect(part.facts.Triangles).toBeLessThan(last);
        last = part.facts.Triangles;
      }
    });
  }
  it("exposes editable values through all five Models cards", async () => {
    for (const key of ["deck", "station", "runway", "dais", "transfer"]) {
      const card = cards.find((c) => c.id === "observation-" + key);
      if (!card) throw Error("Missing observation " + key);
      for (const p of card.presets) {
        const v = checkedGalleryValues(card, p.values);
        const out = await card.build(v);
        expect(out.meshes.length).toBeGreaterThan(0);
      }
    }
  });
});

describe("Walk-in terminal approaches", () => {
  it("keeps every legacy card and the unrequested deck byte-stable", async () => {
    const digest = createHash("sha256");
    for (const key of ["deck", "dais", "station", "transfer", "runway"]) {
      const card = cards.find((c) => c.id === "observation-" + key);
      if (!card) throw Error("Missing observation " + key);
      for (const p of card.presets)
        for (const lod of [0, 1, 2]) {
          const model = await card.build({ ...p.values, lod });
          digest.update(JSON.stringify(model.facts));
          for (const m of model.meshes) {
            if (!m.normals) throw Error("Missing deck normals");
            digest
              .update(m.positions)
              .update(m.indices)
              .update(m.normals)
              .update(JSON.stringify(m.surfaces));
          }
        }
    }
    // Frozen before the optional cut; covers all 33 original resident outputs.
    expect(digest.digest("hex")).toBe(
      "750f06d36b524aa3c9002472c7431771ef8548e94cd8695ca823b307c01c414c",
    );
    const old = await buildObservationDeck(),
      disabled = await buildObservationDeck(0, {}, { ...defaultDeckLayout, consoleAccess: false });
    expect(hash(old.contact)).toBe(hash(disabled.contact));
    expect(hash(soup(old.meshes))).toBe(hash(soup(disabled.meshes)));
    expect(
      planObservationDeck.bind(null, {}, { ...defaultDeckLayout, consoleAccess: 1 as never }),
    ).toThrow();
  });
  for (const [name, params, w] of [
    ["regular", {}, 16],
    [
      "narrow toe",
      { padLength: 2.82, padRadius: 1.39, padOffset: 0.375, wellDepth: 0.19, padLift: 0.36 },
      14,
    ],
    [
      "wide envelope",
      { padLength: 2.13, padRadius: 1.02, padOffset: 0.47, wellDepth: 0.075, padLift: 0.15 },
      21,
    ],
  ] as const) {
    it("walks both pads at every LOD, with no masked trough: " + name, async () => {
      let physical: string | undefined;
      for (const lod of [0, 1, 2] as const) {
        const deck = await buildObservationDeck(lod, params, {
          ...defaultDeckLayout,
          halfWidth: w,
          consoleAccess: true,
        });
        await verifyObservationDeck(deck);
        const stamp = hash(deck.contact);
        expect(stamp).toBe(physical ?? stamp);
        physical = stamp;
        const { plan: p } = deck,
          visible = soup(deck.meshes);
        expect(deck.construction.supports.filter((s) => s.id.includes(".access."))).toHaveLength(4);
        for (const {
          at: [x, h, z],
        } of [p.mounts.leftConsole, p.mounts.rightConsole]) {
          // Both the centre line and the two edges must be passable. Sample
          // irregularly to avoid ambiguities at shared triangle boundaries.
          for (const delta of [-0.539, -0.406, 0.017, 0.413, 0.542]) {
            const visited = new Set<number>();
            let previous = 0;
            for (let i = 0; i < 18; i++) {
              const distance = (p.recess + 0.036) * (1 - (i + 0.21) / 18);
              const probe = z - distance;
              const levels = hits(deck.contact, 1, probe, x + delta);
              expect(levels).toHaveLength(1);
              const y = levels[0] ?? NaN;
              expect(y).toBeCloseTo(floor(visible, x + delta, probe), 5);
              expect(y).toBeGreaterThanOrEqual(previous - 1e-6);
              expect(y - previous).toBeLessThanOrEqual(0.180001);
              previous = y;
              visited.add(Math.round((2 * y) / h));
            }
            expect([...visited]).toEqual([0, 1, 2]);
          }
          // A genuine narrow opening, not filling the entire recessed moat.
          const q = z - (p.recess + p.c.padRadius) / 2;
          expect(floor(deck.contact, x + 0.61, q)).toBeCloseTo(-p.c.wellDepth, 5);
          expect(z - p.recess - p.front - p.run).toBeGreaterThan(0.31);
        }
      }
    });
  }
});
