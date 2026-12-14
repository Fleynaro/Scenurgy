import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { validateBuiltAsset, type PreparedAsset } from "@scenurgy/asset-sdk";
import { createStaticOpticalRays } from "../../../apps/client/perception/static-rays";
import { identity, stamp, symbol } from "../perception/optical-fixture";
import { parseDurableId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { readFaces, type RouteMesh } from "@scenurgy/generation/routes/mesh";
import { verifyLevelRoad, verifyPlanarRoadRamp } from "@scenurgy/generation/routes/ramp";
import {
  buildRoadBearing,
  exactGroundProof,
  measureBearingSeat,
  verifyRoadBearing,
  type RoadBearingRequest,
  type RoadBearingSurvey,
} from "@scenurgy/settlement-pack/transport/bearing";
import { extractBearingSource } from "@scenurgy/settlement-pack/transport/bearing-source";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";

const key = (s: string) => parseDurableId("survey:" + s, "");
const frame = key("district");

/** Independent soil is intentionally an open sheet. Render and native
 * triangulations disagree on the diagonal but agree on the whole footprint. */
function soil(x: number, z: number, y: number, half: number, alternate: boolean): RouteMesh {
  return {
    positions: Float32Array.from(
      [x - half, y, z - half, x - half, y, z + half, x + half, y, z + half, x + half, y, z - half],
      (v) => v / 1000,
    ),
    indices: new Uint16Array(alternate ? [0, 1, 3, 1, 2, 3] : [0, 1, 2, 0, 2, 3]),
  };
}

/** The road is three times the contact length. Its centre is deliberately
 * offset 250 mm from the bearing. Registered endpoints here are computed
 * in frame-space, not by interrogating the provider's output. */
function fixture({
  alongX = true,
  reverse = false,
  x = 3000,
  z = -5250,
  length = 2000,
  width = 2500,
  ground = -625,
  height = 5500,
  rise = 250,
  wall = false,
} = {}) {
  const direction = reverse ? -1 : 1;
  const point = (s: number, y: number, offset = 0): Vec3 =>
    alongX ? [x + direction * s, y, z + offset] : [x + offset, y, z + direction * s];
  const base = ground + height;
  const request: RoadBearingRequest = {
    frame,
    id: key("pier"),
    deckId: key("highway"),
    foundationId: key("ground"),
    kind: wall ? "abutment" : "column",
    fromMm: point(0, base),
    toMm: point(length, base + rise),
    widthMm: width,
    groundMm: ground,
  };
  const thicknessMm = 375;
  const deckRecipe = {
    frame,
    fromMm: point(-length, base - rise + thicknessMm, 250),
    toMm: point(2 * length, base + 2 * rise + thicknessMm, 250),
    widthMm: width + 1000,
    thicknessMm,
  };
  const deck = { ...buildPlanarRoadDeck(deckRecipe), id: request.deckId };
  const [sx, , sz] = point(length / 2, ground);
  const half = Math.max(width, length) / 2 + 500;
  const foundation = {
    id: request.foundationId,
    frame,
    kind: "soil" as const,
    geometry: soil(sx, sz, ground, half, false),
    collision: soil(sx, sz, ground, half, true),
  };
  const survey: RoadBearingSurvey = { deck, foundation, clearances: [] };
  return { request, survey, deck, deckRecipe, foundation };
}

/** Change a whole mesh rather than lying in a metadata field. */
function shift(mesh: RouteMesh, k: 0 | 1 | 2, distance: number): RouteMesh {
  const positions = mesh.positions.map((v, i) => (i % 3 === k ? v + distance : v));
  return { positions, indices: mesh.indices.slice() };
}

describe("frame-local structural road bearing", () => {
  it("rebuilds all three native details with invariant contacts, exact budgets and independently readable slots", () => {
    for (const wall of [false, true]) {
      const { request, survey, deckRecipe, deck } = fixture({ alongX: false, reverse: true, wall });
      const original = buildRoadBearing(request);
      const bytes: number[] = [];
      for (const level of [0, 1, 2] as const) {
        const beam = buildRoadBearing(structuredClone(request), level),
          g = beam.geometry;
        const lod = beam.lods[level];
        expect(beam.collision).toEqual(original.collision);
        expect(beam.attachments).toEqual(original.attachments);
        expect(beam.attachments.map((p) => [p.id, p.required, p.tolerance])).toEqual([
          ["foundation", true, 0],
          ["underside", true, 0],
        ]);
        expect(beam.parts.map((p) => p.id)).toEqual([
          "bedding",
          "footing",
          "haunch",
          request.kind,
          "corbel",
          "cap",
          "soffit-seat",
        ]);
        expect(g.surfaces.map((p) => p.slot)).toEqual(beam.slots.map((s) => s.id));
        expect(lod?.exactParts).toEqual(beam.slots.map((s) => s.part));
        const size = g.positions.byteLength + g.indices.byteLength + g.normals.byteLength;
        expect(size).toBe(lod?.maxBytes);
        expect(g.indices.length / 3).toBe(lod?.maxTriangles);
        expect(beam.collision.indices.length).toBe(276);
        bytes.push(size);
        expect(verifyRoadBearing(request, beam, structuredClone(survey))).toMatchObject({
          kind: "Verified",
          bearing: request.id,
          foundationKind: "soil",
          minHeightMm: 5500,
          footprintMm2: 5000000,
        });
        expect(
          verifyPlanarRoadRamp(deck, [beam], {
            ...deckRecipe,
            gradePermille: 200,
            headroomMm: 2400,
          }).kind,
        ).toBe("Verified");
        const measured = readFaces(g, [0, 0, 0]);
        if (typeof measured === "string") throw Error("Unreadable native panels");
        for (const slot of g.surfaces) {
          const first = measured[slot.firstIndex / 3];
          if (!first) throw Error("Unreferenced feature");
          const part = beam.slots.find((s) => s.id === slot.slot);
          expect(part?.optical.kind).toBe("opaque");
          if (slot.slot === "bedding") expect(first.normal[1]).toBeLessThan(0);
          if (slot.slot === "soffit-seat") expect(first.normal[1]).toBeGreaterThan(0);
        }
      }
      expect(bytes).toEqual([4968, 3240, 2376]);
    }
  });

  it("resolves each semantic surface and only the nearest opaque instance from actual indexed optics", () => {
    for (const wall of [false, true]) {
      const { request } = fixture({ x: 0, z: 0, ground: 0, height: 6000, rise: 250, wall });
      const main = buildRoadBearing(request);
      // This optical test fixture supplies the four host pins only. Parts,
      // poses, material provenance and buffers are from actual native stock;
      // the reference raycaster neither sees nor substitutes its collider.
      const prepared: PreparedAsset = {
        provider: symbol("regular-bearing"),
        packageDigest: "a".repeat(64),
        catalog: "b".repeat(64),
        dependencyFingerprint: "c".repeat(64),
        recipeVersion: 1,
        digest: "d".repeat(64),
        construction: {
          schemaVersion: 1,
          bounds: { min: [0, 0, -1.25], max: [2, 6.25, 1.25] },
          accuracy: "exact",
          parts: main.parts,
          slots: main.slots,
          attachments: main.attachments,
          lods: main.lods,
          supports: [],
          colliders: [],
          body: { kind: "static" },
          fracture: { kind: "none", reason: symbol("fixed") },
        },
      };
      const built = (level: 0 | 1 | 2) => ({
        schemaVersion: 1 as const,
        recipe: prepared.digest,
        level,
        geometry: [buildRoadBearing(request, level).geometry],
      });
      for (const level of [0, 1, 2] as const) {
        const report = validateBuiltAsset(prepared, built(level));
        expect(report.triangles).toBe(main.lods[level]?.maxTriangles);
        expect(report.bytes).toBe(main.lods[level]?.maxBytes);
      }
      const instance = {
        id: request.id,
        prepared,
        built: built(0),
        thinSheets: [],
        pose: identity,
      };
      const behind = {
        ...instance,
        id: key("rear"),
        pose: { ...identity, position: [0, 0, 5] as Vec3 },
      };
      const expected = { ...stamp, frame };
      const cast = createStaticOpticalRays(
        expected,
        [{ min: [-4, -2, -4], max: [4, 8, 9] }],
        [behind, instance],
      );
      const trace = (from: Vec3, to: Vec3) => cast({ expected, from, to });
      for (const [height, slot] of [
        [0.125, "footing"],
        [0.32, "haunch"],
        [1.25, request.kind],
        [5.61, "corbel"],
        [5.85, "cap"],
      ] as const) {
        const front: Vec3 = [0.93, height, -3],
          rear: Vec3 = [0.93, height, 8];
        expect(trace(front, rear)).toMatchObject({
          kind: "Blocked",
          surface: { instance: request.id, part: slot, slot },
        });
        expect(trace(rear, front)).toMatchObject({
          kind: "Blocked",
          surface: { instance: behind.id, part: slot, slot },
        });
      }
      expect(trace([0.86, -1, 0.14], [0.86, 0.78, 0.14])).toMatchObject({
        kind: "Blocked",
        surface: { part: "bedding" },
      });
      expect(trace([0.86, 7, 0.14], [0.86, 5, 0.14])).toMatchObject({
        kind: "Blocked",
        surface: { part: "soffit-seat" },
      });
      // Below the flared cap an unoccluded shoulder is real; an AABB would hide it.
      expect(trace([0.14, 3, -3], [0.14, 3, 8]).kind).toBe("Clear");
    }
  });

  it("retains grounded contacts across signed, rotated, differently scaled and pitched decks", () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        fc.integer({ min: -100, max: 100 }),
        fc.integer({ min: -100, max: 100 }),
        fc.integer({ min: 4, max: 30 }),
        fc.integer({ min: 3, max: 21 }),
        fc.integer({ min: -45, max: 20 }),
        fc.integer({ min: 18, max: 110 }),
        fc.integer({ min: -5, max: 5 }),
        fc.constantFrom(0 as const, 1 as const, 2 as const),
        (alongX, reverse, wall, x, z, l, w, g, h, dy, level) => {
          const { request, survey } = fixture({
            alongX,
            reverse,
            wall,
            x: x * 125,
            z: z * 125,
            length: l * 250,
            width: w * 250,
            ground: g * 125,
            height: h * 125,
            rise: dy * 125,
          });
          const result = verifyRoadBearing(request, buildRoadBearing(request, level), survey);
          expect(result).toMatchObject({
            kind: "Verified",
            minHeightMm: (h + Math.min(0, dy)) * 125,
            footprintMm2: l * w * 62500,
          });
        },
      ),
      { seed: 44703, numRuns: 96 },
    );
  });

  it.each([
    { alongX: false, reverse: true, length: 3750, width: 3250, ground: -3500, rise: -500 },
    { alongX: true, reverse: true, length: 1500, width: 1750, ground: 2125, rise: 125 },
  ])(
    "refuses a moved road, terrain hole, shaft cut, wrong contributor and stale contact in $ground mm soil",
    (options) => {
      const { request, survey, foundation, deck } = fixture(options);
      const piece = buildRoadBearing(request, 1);
      const test = (s: RoadBearingSurvey) => verifyRoadBearing(request, piece, s);
      expect(test(survey).kind).toBe("Verified");
      for (const stream of ["geometry", "collision"] as const) {
        expect(
          test({ ...survey, deck: { ...deck, [stream]: shift(deck[stream], 1, 0.125) } }),
        ).toMatchObject({
          kind: "Rejected",
          reason: "MissingDeckContact",
          stream,
        });
        expect(
          test({ ...survey, deck: { ...deck, [stream]: shift(deck[stream], 1, -0.125) } }),
        ).toMatchObject({
          kind: "Rejected",
          reason: "Intrusion",
          stream,
        });
        expect(
          test({
            ...survey,
            foundation: { ...foundation, [stream]: shift(foundation[stream], 1, -0.125) },
          }),
        ).toMatchObject({
          kind: "Rejected",
          reason: "MissingFoundationContact",
          stream,
        });
        expect(
          test({
            ...survey,
            foundation: { ...foundation, [stream]: shift(foundation[stream], 1, 0.125) },
          }),
        ).toMatchObject({
          kind: "Rejected",
          reason: "Intrusion",
          stream,
        });
        // The deck is initially 250 mm wider on its narrow side.
        // A 312.5 mm lateral slide loses one 62.5 mm strip, although the
        // midpoint, slope, coverage of both centre stations and height agree.
        expect(
          test({
            ...survey,
            deck: { ...deck, [stream]: shift(deck[stream], options.alongX ? 2 : 0, 0.3125) },
          }),
        ).toMatchObject({ kind: "Rejected", reason: "MissingDeckContact", stream });
        const g = foundation[stream];
        // Aggregate triangle area is unchanged. Both now cover the same half.
        const duplicate = {
          positions: g.positions,
          indices: new Uint16Array([...g.indices.slice(0, 3), ...g.indices.slice(0, 3)]),
        };
        expect(
          test({ ...survey, foundation: { ...foundation, [stream]: duplicate } }),
        ).toMatchObject({
          kind: "Rejected",
          reason: "MissingFoundationContact",
          stream,
        });
        const bay = structuredClone(piece);
        bay[stream].indices.copyWithin(36, 0, 6);
        expect(verifyRoadBearing(request, bay, survey)).toMatchObject({
          kind: "Rejected",
          reason: "Structure",
          stream,
        });
      }
      expect(test({ ...survey, deck: { ...deck, frame: key("wrong") } })).toMatchObject({
        kind: "Rejected",
        reason: "Registration",
      });
      expect(test({ ...survey, foundation: { ...foundation, id: request.deckId } }).kind).toBe(
        "Rejected",
      );
      expect(test({ ...survey, foundation: { ...foundation, kind: "foundation" } })).toMatchObject({
        kind: "Verified",
        foundationKind: "foundation",
      });
      expect(verifyRoadBearing(request, undefined, survey).kind).toBe("Rejected");
      expect(verifyRoadBearing(request, piece, undefined).kind).toBe("Rejected");
      expect(
        test({
          ...survey,
          foundation: {
            ...foundation,
            collision: { positions: new Float32Array(), indices: new Uint16Array() },
          },
        }),
      ).toMatchObject({
        kind: "Rejected",
        reason: "InvalidMesh",
        stream: "collision",
      });
    },
  );

  it("cannot register a disconnected false seat beneath a floating upper road", () => {
    const { request, deck, deckRecipe, survey } = fixture({ alongX: false, rise: 0, wall: true });
    const lower = buildPlanarRoadDeck({ ...deckRecipe, widthMm: request.widthMm + 500 });
    const moved = shift(deck.collision, 1, 1.25);
    const offset = moved.positions.length / 3;
    const falseDeck = {
      ...deck,
      collision: {
        positions: new Float32Array([...moved.positions, ...lower.collision.positions]),
        indices: new Uint16Array([
          ...moved.indices,
          ...lower.collision.indices.map((i) => i + offset),
        ]),
      },
    };
    expect(
      verifyRoadBearing(request, buildRoadBearing(request), { ...survey, deck: falseDeck }),
    ).toMatchObject({
      kind: "Rejected",
      reason: "MissingDeckContact",
      stream: "collision",
    });
  });

  it("tests actual tapered volume, not the outer bounding box or boundary triangles only", () => {
    const { request, survey } = fixture({ x: 0, z: 0, ground: 0, height: 6000, rise: 250 });
    const piece = buildRoadBearing(request, 2);
    const check = (minMm: Vec3, maxMm: Vec3) =>
      verifyRoadBearing(request, piece, { ...survey, clearances: [{ minMm, maxMm }] });
    // Completely enclosed by the shaft. An intersection test which cast rays
    // only against six outside faces of the reserved volume would miss it.
    expect(check([800, 1250, -25], [950, 1500, 25])).toMatchObject({
      kind: "Rejected",
      reason: "Clearance",
    });
    expect(check([800, 1250, 800], [950, 1500, 1200]).kind).toBe("Verified");
    expect(check([800, 1250, 625], [950, 1500, 1200]).kind).toBe("Verified");
    expect(check([800, 1250, 624], [950, 1500, 1200]).kind).toBe("Rejected");
    expect(check([800, 100, 800], [950, 300, 1200]).kind).toBe("Rejected");
    // This box is above the lower edge of the tilted cap but below its upper end.
    expect(check([0, 6050, -10], [250, 6300, 10]).kind).toBe("Verified");
    expect(check([1750, 6050, -10], [2000, 6300, 10]).kind).toBe("Rejected");
    const road = {
      frame,
      fromMm: [1000, 1250, -4000] as Vec3,
      toMm: [1000, 1250, 4000] as Vec3,
      widthMm: 1250,
      thicknessMm: 250,
    };
    expect(
      verifyLevelRoad(buildPlanarRoadDeck(road), [piece], { ...road, headroomMm: 2000 }),
    ).toMatchObject({
      kind: "Rejected",
      reason: "Obstruction",
    });
  });

  it("keeps the declared compact streams and contact ports honest after transfer", () => {
    const { request, survey } = fixture({ alongX: false, reverse: true, wall: true });
    const stock = buildRoadBearing(request, 2);
    const expanded = { ...stock.geometry, indices: Uint32Array.from(stock.geometry.indices) };
    expect(verifyRoadBearing(request, { ...stock, geometry: expanded }, survey)).toMatchObject({
      kind: "Rejected",
      reason: "Structure",
      stream: "geometry",
    });
    const misbound = { ...stock.geometry, surfaces: [...stock.geometry.surfaces].reverse() };
    expect(verifyRoadBearing(request, { ...stock, geometry: misbound }, survey)).toMatchObject({
      kind: "Rejected",
      reason: "Structure",
      stream: "geometry",
    });
    const ports = stock.attachments.map((p) => ({ ...p, tolerance: 0.001 }));
    expect(verifyRoadBearing(request, { ...stock, attachments: ports }, survey)).toMatchObject({
      kind: "Rejected",
      reason: "Structure",
    });
    const high = stock.attachments.find((p) => p.id === "underside");
    if (!high) throw Error("Missing deck contact");
    const [x, y, z, w] = high.pose.rotation;
    // Reconstruct +Y transformed by the stored quaternion. On a grade rising
    // towards -Z the outward normal must tilt towards +Z, not world up.
    const n = [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)];
    expect(n[0]).toBe(0);
    expect(n[1]).toBeCloseTo(8 / Math.sqrt(65), 12);
    expect(n[2]).toBeCloseTo(1 / Math.sqrt(65), 12);
    const receiver = structuredClone(stock, {
      transfer: [stock.geometry.positions.buffer, stock.collision.indices.buffer],
    });
    expect(verifyRoadBearing(request, receiver, survey).kind).toBe("Verified");
    expect(verifyRoadBearing(request, stock, survey).kind).toBe("Rejected");
  });

  it("rejects unrepresentable or unbounded work before it can establish support", () => {
    const { request, survey } = fixture();
    for (const bad of [
      { ...request, groundMm: -624 },
      { ...request, widthMm: 40000 },
      { ...request, toMm: [1000, 2000, 3000] as Vec3 },
      { ...request, groundMm: 4500 },
    ]) {
      expect(() => buildRoadBearing(bad)).toThrow(RangeError);
      expect(verifyRoadBearing(bad, buildRoadBearing(request), survey)).toMatchObject({
        kind: "Rejected",
        reason: "Request",
      });
    }
    const clear = { minMm: [-1000, 0, 0] as Vec3, maxMm: [0, 1000, 1000] as Vec3 };
    const stock = buildRoadBearing(request);
    expect(
      verifyRoadBearing(request, stock, {
        ...survey,
        clearances: Array.from({ length: 65 }, () => clear),
      }),
    ).toMatchObject({
      kind: "Rejected",
      reason: "BudgetExceeded",
    });
    const reversed = structuredClone(stock);
    reversed.geometry.normals[1] = 1;
    expect(verifyRoadBearing(request, reversed, survey)).toMatchObject({
      kind: "Rejected",
      reason: "Structure",
    });
  });
});

describe("registered road bearing landscape excerpts", () => {
  function withRemote(mesh: RouteMesh): RouteMesh {
    const offset = mesh.positions.length / 3;
    return {
      positions: Float32Array.from([...mesh.positions, 90, 8, 101, 90, 9, 103, 93, 10, 102]),
      indices: Uint32Array.from([...mesh.indices, offset, offset + 1, offset + 2]),
    };
  }
  it.each([true, false])(
    "copies only near source faces, without replacing independently indexed streams (alongX=%s)",
    (alongX) => {
      const { request, survey, foundation } = fixture({
        alongX,
        reverse: true,
        x: -10750,
        z: 13625,
        ground: 1375,
      });
      const source = {
        ...foundation,
        geometry: withRemote(foundation.geometry),
        collision: withRemote(foundation.collision),
      };
      const patch = extractBearingSource(request, source);
      if (patch.kind !== "Patch") throw Error(JSON.stringify(patch));
      expect(patch.foundation.geometry.positions).toHaveLength(12);
      expect(patch.foundation.collision.positions).toHaveLength(12);
      expect(patch.foundation.geometry).not.toEqual(patch.foundation.collision);
      const seal = [...patch.foundation.geometry.positions];
      source.geometry.positions[1] = 25;
      expect([...patch.foundation.geometry.positions]).toEqual(seal);
      expect(
        verifyRoadBearing(request, buildRoadBearing(request), {
          ...survey,
          foundation: patch.foundation,
        }),
      ).toMatchObject({ kind: "Verified", foundation: request.foundationId });
    },
  );
  it("keeps slope and unsupported regions instead of assigning a synthetic flat bed", () => {
    const { request, survey, foundation } = fixture({
      alongX: false,
      reverse: true,
      x: -17500,
      z: 9625,
    });
    const collision = {
      ...foundation.collision,
      positions: foundation.collision.positions.map((v, i) =>
        i % 3 === 1 && i > 3 ? v + 0.25 : v,
      ),
    };
    const patch = extractBearingSource(request, {
      ...foundation,
      geometry: withRemote(foundation.geometry),
      collision: withRemote(collision),
    });
    if (patch.kind !== "Patch") throw Error(JSON.stringify(patch));
    expect(
      verifyRoadBearing(request, buildRoadBearing(request), {
        ...survey,
        foundation: patch.foundation,
      }),
    ).toMatchObject({ kind: "Rejected", stream: "collision" });
    expect(
      extractBearingSource(request, { ...foundation, collision: shift(collision, 0, -17) }),
    ).toEqual({ kind: "Rejected", reason: "MissingTriangles", stream: "collision" });
    expect(extractBearingSource(request, { ...foundation, id: key("adjacent-owner") })).toEqual({
      kind: "Rejected",
      reason: "Scope",
    });
  });
  it("does not ignore malformed unrelated source triangles or saturate the excerpt budget", () => {
    const { request, foundation } = fixture();
    const invalid = withRemote(foundation.geometry);
    invalid.indices[invalid.indices.length - 1] = 1_234;
    expect(extractBearingSource(request, { ...foundation, geometry: invalid })).toEqual({
      kind: "Rejected",
      reason: "InvalidSource",
      stream: "geometry",
    });
    const triangles = Uint32Array.from(
      { length: 4097 * 3 },
      (_, i) => foundation.geometry.indices[i % 3] ?? 0,
    );
    expect(
      extractBearingSource(request, {
        ...foundation,
        geometry: { ...foundation.geometry, indices: triangles },
      }),
    ).toEqual({ kind: "Rejected", reason: "BudgetExceeded", stream: "geometry" });
  });
});

it.each([
  { axis: 0, reversed: false, delta: 2 ** -17 },
  { axis: 2, reversed: true, delta: -(2 ** -14) },
] as const)(
  "measures finer original soil in both streams without moving $axis stock",
  ({ axis, reversed, delta }) => {
    const { request, survey, foundation } = fixture({
      alongX: axis === 0,
      reverse: reversed,
    });
    const real = {
      ...foundation,
      geometry: shift(foundation.geometry, axis, delta),
      collision: shift(foundation.collision, axis, -2 * delta),
    };
    const { groundMm, ...seat } = request;
    const precise: RoadBearingRequest = { ...request, foundationProof: exactGroundProof };
    const bearing = buildRoadBearing(precise);
    expect(bearing).toEqual(buildRoadBearing(request));
    expect(measureBearingSeat(precise, real, undefined, "allow-fine")).toMatchObject({
      kind: "Rejected",
      reason: "Registration",
    });
    expect(measureBearingSeat(seat, real)).toEqual({ kind: "Rejected", reason: "InvalidMesh" });
    expect(measureBearingSeat(seat, real, undefined, "only-fine")).toEqual({
      kind: "Measured",
      request: { ...seat, groundMm, foundationProof: exactGroundProof },
    });
    expect(verifyRoadBearing(request, bearing, { ...survey, foundation: real })).toMatchObject({
      kind: "Rejected",
      reason: "InvalidMesh",
    });
    expect(verifyRoadBearing(precise, bearing, { ...survey, foundation: real }).kind).toBe(
      "Verified",
    );
    expect(verifyRoadBearing(precise, bearing, survey)).toMatchObject({
      kind: "Rejected",
      reason: "Registration",
    });

    const lost = {
      ...real,
      collision: { ...real.collision, indices: real.collision.indices.slice(3) },
    };
    expect(measureBearingSeat(seat, lost, undefined, "allow-fine")).toEqual({
      kind: "Rejected",
      reason: "MissingFoundationContact",
    });
    expect(verifyRoadBearing(precise, bearing, { ...survey, foundation: lost })).toMatchObject({
      kind: "Rejected",
      reason: "MissingFoundationContact",
      stream: "collision",
    });

    const raised = { ...real, collision: shift(real.collision, 1, 2 ** -14) };
    expect(verifyRoadBearing(precise, bearing, { ...survey, foundation: raised })).toMatchObject({
      kind: "Rejected",
      reason: "Intrusion",
      stream: "collision",
    });
    const broken = {
      ...real,
      collision: { ...real.collision, indices: Uint16Array.from([0, 0, 1, 1, 2, 3]) },
    };
    expect(verifyRoadBearing(precise, bearing, { ...survey, foundation: broken })).toMatchObject({
      kind: "Rejected",
      reason: "InvalidMesh",
      stream: "collision",
    });
  },
);
