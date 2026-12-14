import { describe, expect, it, vi } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { buildHallStair, verifyHallStair } from "@scenurgy/settlement-pack";
import type { HallStair, HallStairRequest } from "@scenurgy/settlement-pack";

const anchor: HallStairRequest = {
  frame: parseDurableId("hall:test", ""),
  westMm: 0,
  floorMm: 0,
  centerZmm: 0,
};
type Soup = Pick<HallStair["geometry"], "positions" | "indices">;

/** Read XYZ through *actual indices*, independently of part labels, normals or a constructor.
 * @param s - Final rendered or collision mesh. @param i - Index-buffer address. */
function pt(s: Soup, i: number): Vec3 {
  const k = s.indices[i];
  if (k === undefined) throw Error("Incomplete test triangle");
  const x = s.positions[3 * k],
    y = s.positions[3 * k + 1],
    z = s.positions[3 * k + 2];
  if (x === undefined || y === undefined || z === undefined) throw Error("Unbacked test vertex");
  return [x, y, z];
}

/** Shoot a ray down (axis=Y) or east/west (axis=X) by independent barycentric interpolation.
 * @param s - Final indexed triangles. @param axis - Axis normal to the 2D projection.
 * @param u - X along a vertical ray, Y along a horizontal ray. @param z - Across the tread.
 * @returns All hit coordinates. Degenerate projected (edge-on) faces are skipped, not hits. */
function slice(s: Soup, axis: 0 | 1, u: number, z: number): number[] {
  const hits: number[] = [],
    other = axis === 0 ? 1 : 0;
  for (let i = 0; i < s.indices.length; i += 3) {
    const a = pt(s, i),
      b = pt(s, i + 1),
      c = pt(s, i + 2);
    const vx = b[other] - a[other],
      vz = b[2] - a[2],
      wx = c[other] - a[other],
      wz = c[2] - a[2];
    const determinant = vx * wz - vz * wx;
    if (determinant === 0) continue;
    const x = u - a[other],
      zz = z - a[2],
      t = (x * wz - zz * wx) / determinant,
      q = (vx * zz - vz * x) / determinant;
    if (t >= 0 && q >= 0 && t + q <= 1)
      hits.push(a[axis] + t * (b[axis] - a[axis]) + q * (c[axis] - a[axis]));
  }
  return hits;
}

describe("real 16-rise measured hall stair", () => {
  it("ray-measures all sixteen stepped surfaces, risers and landing in both final representations", () => {
    const result = buildHallStair(anchor);
    // Assert the actual storage budget advertised by this edition, not a theoretical box count.
    const buffers = [
      result.geometry.positions,
      result.geometry.normals,
      result.geometry.indices,
      result.collision.positions,
      result.collision.indices,
    ];
    expect(buffers.reduce((bytes, v) => bytes + v.byteLength, 0)).toBe(11_976);
    expect(result.geometry.positions.length / 3).toBe(354);
    expect(result.collision.positions.length / 3).toBe(98);
    expect(result.parts.length).toBe(36);
    for (const s of [result.geometry, result.collision]) {
      for (let i = 0; i < 16; i++) {
        const x = 3 + i * 0.3125,
          top = (i + 1) * 0.1875,
          width = i === 15 ? 1.25 : 0.3125;
        // Opposite shoulders and both ends of the tread must be supported. A sloping ramp can
        // match a single centre sample but cannot agree at the two near-edge samples.
        for (const z of [-4.23, -3.49, -2.77])
          for (const dx of [0.015625, width / 2, width - 0.015625]) {
            expect(Math.max(...slice(s, 1, x + dx, z))).toBe(top);
          }
        const wallHits = slice(s, 0, top - 0.09375, -3.51);
        expect(Math.min(...wallHits)).toBe(x);
        // The union has no internal back faces at higher steps: an east ray inside hits just its
        // entry riser and terminal end, not the edges of sixteen overlapping proxy boxes.
        expect(new Set(wallHits)).toEqual(new Set([x, 8.9375]));
      }
      expect(slice(s, 1, 2.999, -3.5)).toEqual([]);
      expect(slice(s, 1, 8.938, -3.5)).toEqual([]);
      expect(slice(s, 1, 4, -4.251)).toEqual([]);
      expect(slice(s, 1, 4, -2.749)).toEqual([]);
    }
    const m = verifyHallStair(anchor, result);
    expect(m).toMatchObject({
      kind: "Verified",
      riserCount: 16,
      riseMm: 187.5,
      goingMm: 312.5,
      totalRiseMm: 3000,
      clearWidthMm: 1500,
      landingDepthMm: 1250,
    });
    if (m.kind !== "Verified") throw Error("Reference staircase rejected");
    expect(m.treads[0]).toEqual({
      fromXmm: 3000,
      toXmm: 3312.5,
      yMm: 187.5,
      minZmm: -4250,
      maxZmm: -2750,
    });
    expect(m.treads.at(-1)).toEqual({
      fromXmm: 7687.5,
      toXmm: 8937.5,
      yMm: 3000,
      minZmm: -4250,
      maxZmm: -2750,
    });
  });

  it("is invariant under sign, dyadic translation and exact large frame coordinates; fresh requests own their buffers", () => {
    for (const origin of [-65_536_000, -20187.5, -62.5, 62.5, 17125, 65_536_000]) {
      const translated = { ...anchor, westMm: origin, floorMm: -origin, centerZmm: origin };
      const one = buildHallStair(translated),
        two = buildHallStair(translated);
      expect(one.geometry.positions).toEqual(two.geometry.positions);
      expect(one.geometry.positions.buffer).not.toBe(two.geometry.positions.buffer);
      const m = verifyHallStair(translated, one);
      if (m.kind !== "Verified") throw Error("Representable hall translation failed");
      expect(m.treads[0]).toEqual({
        fromXmm: origin + 3000,
        toXmm: origin + 3312.5,
        yMm: -origin + 187.5,
        minZmm: origin - 4250,
        maxZmm: origin - 2750,
      });
      // A valid asset at one translation is not proof at another hall's address.
      expect(verifyHallStair(anchor, one).kind).toBe("Rejected");
    }
    for (const bad of [1, 0.01, NaN, Infinity, 65_536_062.5])
      expect(() => buildHallStair({ ...anchor, floorMm: bad })).toThrow();
  });

  it("accepts a genuine alternative diagonal yet rejects equal-area overlap and holes independently on either layer", () => {
    const stair = buildHallStair(anchor),
      tread = stair.parts.find((p) => p.id === "tread-01");
    if (!tread) throw Error("Missing independent first tread control");
    const k = tread.firstIndex;
    for (const layer of [stair.geometry, stair.collision]) {
      const [a, b, c, d] = [
        layer.indices[k],
        layer.indices[k + 1],
        layer.indices[k + 2],
        layer.indices[k + 5],
      ];
      if (a === undefined || b === undefined || c === undefined || d === undefined)
        throw Error("Incomplete control");
      layer.indices.set([a, b, d, b, c, d], k);
    }
    // Contact is a single welded body: native producers may reorder triangles across the entire
    // index buffer, not merely choose another diagonal in the visible tread's range.
    const copy = stair.collision.indices.slice();
    for (let j = 0; j < copy.length; j += 3)
      stair.collision.indices.set(copy.subarray(j, j + 3), copy.length - 3 - j);
    expect(verifyHallStair(anchor, stair).kind).toBe("Verified");
    for (const which of ["geometry", "collision"] as const) {
      const hole = buildHallStair(anchor);
      // Reuse the first triangle as the second, preserving count, assignment, AABB, winding and
      // total area. A valid answer requires complete oriented boundary, not an area checksum.
      hole[which].indices.copyWithin(k + 3, k, k + 3);
      expect(verifyHallStair(anchor, hole)).toEqual({
        kind: "Rejected",
        reason: which === "geometry" ? "RenderBoundary" : "ContactBoundary",
      });
    }
  });

  it("requires exact welded contact and does not confuse good labels or one correct layer with a viable flight", () => {
    const stair = buildHallStair(anchor);
    // Replacing a corner by an existing vertex leaves the byte budget unchanged; it tears the
    // closed indexed shell and cannot be healed by the visual mesh.
    stair.collision.positions.copyWithin(3, 0, 3);
    expect(verifyHallStair(anchor, stair)).toEqual({ kind: "Rejected", reason: "ContactBoundary" });
    const hostile = buildHallStair(anchor);
    hostile.geometry.normals.fill(0, 0, 3);
    expect(verifyHallStair(anchor, hostile).kind).toBe("Rejected");
    const good = buildHallStair(anchor);
    expect(verifyHallStair(anchor, { ...good, parts: good.parts.slice().reverse() }).kind).toBe(
      "Rejected",
    );
    expect(verifyHallStair(anchor, { ...good, version: "unrelated" }).kind).toBe("Rejected");
    expect(
      verifyHallStair(anchor, {
        ...good,
        geometry: { ...good.geometry, indices: new Uint16Array(1) },
      }).kind,
    ).toBe("Rejected");
    expect(
      verifyHallStair(anchor, { ...good, collision: { ...good.collision, solids: [] } }).kind,
    ).toBe("Rejected");
    // A small view into an oversized message must not pass the advertised ownership/byte budget.
    const borrowed = new Float32Array(
      new ArrayBuffer(good.geometry.positions.byteLength + 64),
      32,
      good.geometry.positions.length,
    );
    borrowed.set(good.geometry.positions);
    expect(
      verifyHallStair(anchor, { ...good, geometry: { ...good.geometry, positions: borrowed } })
        .kind,
    ).toBe("Rejected");
    expect(verifyHallStair(anchor, undefined).kind).toBe("Rejected");
  });

  it("survives transfer and does not silently certify a detached producer view", () => {
    const stair = buildHallStair(anchor);
    const views = [
      stair.geometry.positions,
      stair.geometry.normals,
      stair.geometry.indices,
      stair.collision.positions,
      stair.collision.indices,
    ];
    const transfer = views.map((v) => {
      if (!(v.buffer instanceof ArrayBuffer)) throw Error("Shared fixture");
      return v.buffer;
    });
    const moved = structuredClone(stair, { transfer });
    expect(verifyHallStair(anchor, moved).kind).toBe("Verified");
    expect(verifyHallStair(anchor, stair).kind).toBe("Rejected");
  });

  it("balances one bounded observation per phase and isolates exporter failure from geometry truth", () => {
    const finish = vi.fn(),
      observe = vi.fn(() => ({ finish }));
    const stair = buildHallStair(anchor, { observe });
    expect(verifyHallStair(anchor, stair, { observe }).kind).toBe("Verified");
    expect(vi.mocked(observe).mock.calls).toEqual([
      ["settlement.hall_stair.build"],
      ["settlement.hall_stair.verify"],
    ]);
    expect(finish).toHaveBeenCalledTimes(2);
    const down = () => {
      throw Error("offline collector");
    };
    expect(
      verifyHallStair(anchor, buildHallStair(anchor, { observe: down }), {
        observe: () => ({ finish: down }),
      }).kind,
    ).toBe("Verified");
  });
});
