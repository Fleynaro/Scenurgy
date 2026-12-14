import { createHash } from "node:crypto";
import { parseDurableId } from "@scenurgy/contracts";
import { describe, expect, it, vi } from "vitest";
import {
  enumerateFrontagePlacements,
  parcelApproachVersion,
  planFrontagePlacement,
  verifyFrontagePlacement,
} from "@scenurgy/settlement-pack";
import type { FrontagePlacementRequest, FrontageSupportGrid } from "@scenurgy/settlement-pack";

// Independent +X reference in a flat, positive-coordinate workplace. The second case below
// rotates and translates every input into an unrelated frame. Neither needs any water object.
function yard() {
  const frame = parseDurableId("yard:concourse", ""),
    terrainDigest = "d".repeat(64),
    sourceDigest = "e".repeat(64);
  const height = 125,
    ground: FrontageSupportGrid = {
      sourceDigest: terrainDigest,
      frame,
      surface: "triangulatedCells",
      columns: 14,
      rows: 14,
      originXmm: 0,
      originZmm: 0,
      spacingMm: 1000,
      heightsMm: Array.from({ length: 196 }, () => height),
    };
  const stations = [1000, 2000, 3000, 4000].map((xMm) => ({ xMm, yMm: height, zMm: 6000 }));
  const request: FrontagePlacementRequest = {
    frame,
    terrainDigest,
    sourceDigest,
    start: { xMm: 1000, yMm: height, zMm: 6000 },
    parcel: {
      frame,
      sourceDigest,
      footprint: { minXmm: 4000, maxXmm: 10500, minZmm: 3000, maxZmm: 9000 },
      access: { outward: "-x", halfWidthMm: 500, xMm: 4000, yMm: height, zMm: 6000 },
    },
    approach: { version: parcelApproachVersion, frame, sourceDigest, halfWidthMm: 250, stations },
    footprints: [
      { minXmm: 750, maxXmm: 2250, minZmm: 5750, maxZmm: 6250 },
      { minXmm: 1750, maxXmm: 3250, minZmm: 5750, maxZmm: 6250 },
      { minXmm: 2750, maxXmm: 4000, minZmm: 5750, maxZmm: 6250 },
    ],
    profile: { depthMm: 2000, halfWidthMm: 1200, overhangMm: 400, openingHalfWidthMm: 250 },
    insetsMm: [1500, 250, 500],
  };
  return { ground, request };
}

/** Same algorithm, unrelated rotated platform with negative coordinates, different height and
 * asymmetric envelope. All numbers are independently authored here, not obtained from placement. */
function platform() {
  const frame = parseDurableId("platform:upper", ""),
    terrainDigest = "a".repeat(64),
    sourceDigest = "b".repeat(64);
  const ground: FrontageSupportGrid = {
    frame,
    sourceDigest: terrainDigest,
    surface: "triangulatedCells",
    columns: 14,
    rows: 14,
    spacingMm: 1000,
    originXmm: -25000,
    originZmm: 2000,
    heightsMm: Array.from({ length: 196 }, () => 9750),
  };
  const request: FrontagePlacementRequest = {
    frame,
    terrainDigest,
    sourceDigest,
    start: { xMm: -19000, yMm: 9750, zMm: 14000 },
    parcel: {
      frame,
      sourceDigest,
      footprint: { minXmm: -22000, maxXmm: -16000, minZmm: 4500, maxZmm: 11000 },
      access: { outward: "+z", halfWidthMm: 500, xMm: -19000, yMm: 9750, zMm: 11000 },
    },
    approach: {
      version: parcelApproachVersion,
      frame,
      sourceDigest,
      halfWidthMm: 250,
      stations: [14000, 13000, 12000, 11000].map((zMm) => ({ xMm: -19000, yMm: 9750, zMm })),
    },
    footprints: [
      { minXmm: -19250, maxXmm: -18750, minZmm: 12750, maxZmm: 14250 },
      { minXmm: -19250, maxXmm: -18750, minZmm: 11750, maxZmm: 13250 },
      { minXmm: -19250, maxXmm: -18750, minZmm: 11000, maxZmm: 12250 },
    ],
    profile: { depthMm: 3000, halfWidthMm: 1000, overhangMm: 150, openingHalfWidthMm: 250 },
    insetsMm: [300],
  };
  return { ground, request };
}

describe("framed, support-driven geometric placement", () => {
  it("chooses an allowed depth, not the caller's first item, and builds a complete flush connector", () => {
    const { ground, request } = yard();
    const r = planFrontagePlacement(ground, request);
    expect(r.kind).toBe("Placed");
    if (r.kind !== "Placed") return;
    // 250 mm fails roof ownership; 500 mm fits. Check dimensions and real triangle indices, not a flag.
    expect(r.placement).toMatchObject({
      insetMm: 500,
      threshold: { xMm: 4500, yMm: 125, zMm: 6000 },
      pad: { minXmm: 4500, maxXmm: 6500, minZmm: 4800, maxZmm: 7200 },
      roofBounds: { minXmm: 4100, maxXmm: 6900, minZmm: 4400, maxZmm: 7600 },
      connector: {
        positionsMm: [4000, 125, 5750, 4000, 125, 6250, 4500, 125, 6250, 4500, 125, 5750],
        indices: [0, 1, 2, 0, 2, 3],
      },
    });
    expect(planFrontagePlacement(ground, { ...request, insetsMm: [500, 1500, 250, 500] })).toEqual(
      r,
    );
    expect(verifyFrontagePlacement(ground, request, r.placement)).toEqual(r);
  });
  it("changes the actual wall transform when a lateral bearing cell loses support", () => {
    const { ground, request } = yard();
    const altered = {
      ...ground,
      heightsMm: ground.heightsMm.map((h, i) => (i === 4 * 14 + 4 ? 0 : h)),
    };
    // The side of one pad crosses the damaged cell. The central connector and more remote
    // second pad do not. No input coordinate for that final wall is supplied by the caller.
    const result = planFrontagePlacement(altered, request);
    expect(result).toMatchObject({
      kind: "Placed",
      placement: { insetMm: 1500, threshold: { xMm: 5500 } },
    });
    if (result.kind !== "Placed") return;
    // Both are now possible on pristine ground. Verification respects the already chosen
    // 1500 mm transform instead of rerunning an optimizing solve and silently picking 500.
    expect(verifyFrontagePlacement(ground, request, result.placement)).toEqual(result);
    expect(
      verifyFrontagePlacement(ground, { ...request, insetsMm: [500] }, result.placement),
    ).toMatchObject({ kind: "Rejected" });
  });
  it("uses a positive-Z frontage in a different frame and winds both triangles upwards", () => {
    const { ground, request } = platform();
    const result = planFrontagePlacement(ground, request);
    expect(result).toMatchObject({
      kind: "Placed",
      placement: {
        outward: "+z",
        threshold: { xMm: -19000, yMm: 9750, zMm: 10700 },
        pad: { minXmm: -20000, maxXmm: -18000, minZmm: 7700, maxZmm: 10700 },
        connector: { footprint: { minXmm: -19250, maxXmm: -18750, minZmm: 10700, maxZmm: 11000 } },
      },
    });
    if (result.kind !== "Placed") return;
    const { indices, positionsMm: v } = result.placement.connector;
    // Independent signed XZ area check; cannot pass for a folded, vertical or flipped landing.
    for (const off of [0, 3]) {
      const xyz = (i: number, axis: number) => v[(indices[off + i] ?? -1) * 3 + axis] ?? NaN;
      const twiceY =
        (xyz(1, 2) - xyz(0, 2)) * (xyz(2, 0) - xyz(0, 0)) -
        (xyz(1, 0) - xyz(0, 0)) * (xyz(2, 2) - xyz(0, 2));
      expect(twiceY).toBe(500 * 300);
    }
  });
  it("never borrows pins, an unrelated ingress, or undeclared ground and gives specific refusals", () => {
    const { ground, request } = yard(),
      { frame: alien } = platform().ground;
    const nearest = planFrontagePlacement(ground, request);
    expect(nearest.kind).toBe("Placed");
    if (nearest.kind !== "Placed") return;
    expect(planFrontagePlacement({ ...ground, frame: alien }, request)).toEqual({
      kind: "Unknown",
      reason: "Provenance",
    });
    expect(
      planFrontagePlacement(ground, {
        ...request,
        approach: { ...request.approach, sourceDigest: "0".repeat(64) },
      }),
    ).toMatchObject({ kind: "Unknown" });
    expect(planFrontagePlacement({ ...ground, surface: "unverified" }, request)).toMatchObject({
      kind: "Unknown",
    });
    expect(planFrontagePlacement(ground, { ...request, insetsMm: [250] })).toEqual({
      kind: "Rejected",
      reason: "NoAdmittedInset",
    });
    const bad = request.footprints.map((r, i) => (i === 2 ? { ...r, maxXmm: r.maxXmm - 1 } : r));
    expect(planFrontagePlacement(ground, { ...request, footprints: bad })).toEqual({
      kind: "Rejected",
      reason: "Approach",
    });
    // A translated scene can happen to have identical coordinates and supports. Repinning both
    // live read and request still cannot make an old detached candidate current evidence.
    const nextPin = "9".repeat(64);
    expect(
      verifyFrontagePlacement(
        { ...ground, sourceDigest: nextPin },
        { ...request, terrainDigest: nextPin },
        nearest.placement,
      ),
    ).toEqual({ kind: "Rejected", reason: "Candidate" });
    const tampered = {
      ...nearest.placement,
      connector: { ...nearest.placement.connector, indices: [0, 1, 2, 0, 2, 1] },
    };
    expect(verifyFrontagePlacement(ground, request, tampered)).toEqual({
      kind: "Rejected",
      reason: "Candidate",
    });
    const spy = vi.fn(() => 500);
    const accessor = Object.defineProperty({ ...nearest.placement }, "insetMm", {
      enumerable: true,
      get: spy,
    });
    expect(verifyFrontagePlacement(ground, request, accessor)).toEqual({
      kind: "Rejected",
      reason: "Candidate",
    });
    expect(spy).not.toHaveBeenCalled();
  });
  it("accounts for trials and readbacks across alternatives and ends one bounded span on cancellation", () => {
    const { ground, request } = yard();
    expect(planFrontagePlacement(ground, request, { maxTrials: 1 })).toEqual({
      kind: "BudgetExceeded",
      reason: "Trials",
    });
    expect(planFrontagePlacement(ground, request, { maxCells: 2 })).toEqual({
      kind: "BudgetExceeded",
      reason: "Cells",
    });
    const canceled = new AbortController();
    canceled.abort();
    const finish = vi.fn(),
      observe = vi.fn(() => ({ finish }));
    expect(planFrontagePlacement(ground, request, { signal: canceled.signal, observe })).toEqual({
      kind: "Cancelled",
      reason: "Aborted",
    });
    expect(observe).toHaveBeenCalledWith("settlement.placement.frontage.plan");
    expect(finish).toHaveBeenCalledWith("cancelled", "Aborted", {
      "scenurgy.frontage.trials": 0,
      "scenurgy.frontage.cells": 0,
    });
    expect(
      planFrontagePlacement(ground, request, {
        observe: () => {
          throw Error("offline");
        },
      }),
    ).toEqual(planFrontagePlacement(ground, request));
  });
});

describe("finite frontage alternatives without semantic ranking", () => {
  it("enumerates all and only supported insets once, independent of duplicates and source ordering", () => {
    const { ground, request } = yard();
    const permitted = [1500, 250, 500, 1500, 500];
    const select = (insetsMm: readonly number[]) =>
      enumerateFrontagePlacements(ground, { ...request, insetsMm });
    const found = select(permitted);
    expect(found.complete).toBe(true);
    expect(found.outcome).toEqual({ kind: "Enumerated" });
    // At 250 mm the eave protrudes beyond the authorized parcel, while both other
    // roof and connector footprints fit. A first-successful search would lose the far alternative.
    expect(found.placements.map((p) => [p.insetMm, p.threshold.xMm])).toEqual([
      [500, 4500],
      [1500, 5500],
    ]);
    expect(select([...permitted].reverse())).toEqual(found);
    for (const placement of found.placements) {
      expect(verifyFrontagePlacement(ground, request, placement)).toEqual({
        kind: "Placed",
        placement,
      });
    }
    const rotated = platform();
    const set = enumerateFrontagePlacements(rotated.ground, {
      ...rotated.request,
      insetsMm: [1500, 6010, 300],
    });
    expect(set.complete).toBe(true);
    // Same public entry, different cardinal normal and translated negative-X frame.
    expect(set.placements.map((p) => [p.insetMm, p.threshold.zMm])).toEqual([
      [300, 10700],
      [1500, 9500],
    ]);
  });

  it("preserves historical plan and exact readback bytes, including a non-minimal valid request", () => {
    const { ground, request } = yard();
    // SHA-256 of JSON.stringify from unmodified 0d5a8fd, measured before implementation.
    // This detects a change to connector topology, coordinates, pins, or key ordering.
    const bytes = (value: unknown) =>
      createHash("sha256").update(JSON.stringify(value)).digest("hex");
    const minimum = planFrontagePlacement(ground, request),
      high = planFrontagePlacement(ground, { ...request, insetsMm: [1500] });
    expect(bytes(minimum)).toBe("148169098cfec9953ca311987083023c8f7e95583b6f8ec7a8b13c2175d3f63b");
    if (high.kind !== "Placed") throw Error("Historical far pose must be available");
    // Fresh readback must verify 1,500 even when the full domain also permits 500.
    expect(bytes(verifyFrontagePlacement(ground, request, high.placement))).toBe(
      "602f2608b180c48f45849b718f56ef93f7b9ce1b6aee7783102a0e71a598471f",
    );
  });

  it("keeps measured positives on either side of unknown support without closing the domain", () => {
    const { ground, request } = yard();
    // These two lateral vertices are respectively unique to the near/far pad. Neither
    // lies in the shared road or narrow connectors, so an independent pose can still be certified.
    for (const [cornerX, kept] of [
      [4, 1500],
      [8, 500],
    ] as const) {
      const changed = {
        ...ground,
        heightsMm: ground.heightsMm.map((v, i) => (i === 4 * 14 + cornerX ? 0 : v)),
      };
      const found = enumerateFrontagePlacements(changed, request);
      expect(found.complete).toBe(false);
      expect(found.outcome).toEqual({ kind: "Unknown", reason: "LevelSupport" });
      expect(found.placements.map((p) => p.insetMm)).toEqual([kept]);
    }
    // On pristine support no geometry fits [250], and zero alternatives is not a claim
    // that another domain or a different physical algorithm could never realize the request.
    expect(enumerateFrontagePlacements(ground, { ...request, insetsMm: [250] })).toEqual({
      complete: true,
      outcome: { kind: "Enumerated" },
      placements: [],
    });
    for (const partial of [
      enumerateFrontagePlacements({ ...ground, surface: "unverified" }, request),
      enumerateFrontagePlacements(ground, { ...request, terrainDigest: "a".repeat(64) }),
      enumerateFrontagePlacements(ground, { ...request, insetsMm: [0] }),
    ]) {
      expect(partial.complete).toBe(false);
      expect(partial.placements).toEqual([]);
    }
  });

  it("charges a single ingress and one shared trial/cell allowance, never treating a prefix as complete", () => {
    const { ground, request } = yard();
    const finish = vi.fn(),
      observe = vi.fn(() => ({ finish }));
    // Independent positive-area cell counts: common road 4*2=8, near connector/pad 1*2+3*4=14,
    // far connector/pad 2*2+3*4=16. Duplicates and an excluded eave do not incur another readback.
    const target = { ...request, insetsMm: [500, 1500, 250, 500] };
    const exact = enumerateFrontagePlacements(ground, target, {
      maxTrials: 3,
      maxCells: 38,
      observe,
    });
    expect(exact.complete).toBe(true);
    expect(exact.placements.map((p) => p.insetMm)).toEqual([500, 1500]);
    expect(observe).toHaveBeenCalledExactlyOnceWith("settlement.placement.frontage.enumerate");
    expect(finish).toHaveBeenCalledExactlyOnceWith("ok", "Enumerated", {
      "scenurgy.frontage.trials": 3,
      "scenurgy.frontage.cells": 38,
      "scenurgy.frontage.placements": 2,
    });
    for (const [opts, reason] of [
      [{ maxTrials: 2 }, "Trials"],
      [{ maxCells: 37 }, "Cells"],
    ] as const) {
      const partial = enumerateFrontagePlacements(ground, target, opts);
      expect(partial.complete).toBe(false);
      expect(partial.outcome).toEqual({ kind: "BudgetExceeded", reason });
      expect(partial.placements.map((p) => p.insetMm)).toEqual([500]);
    }
    const unplugged = () => ({
      finish: () => {
        throw Error("No exporter");
      },
    });
    expect(enumerateFrontagePlacements(ground, target, { observe: unplugged })).toEqual(exact);
  });

  it("discards an earlier positive when the final height read retires the attempt", () => {
    const { ground, request } = yard();
    const abort = new AbortController(),
      finish = vi.fn();
    const heights = [...ground.heightsMm];
    // Corner (8,8) belongs only to the last positive-area cell of the far pad. Cancellation on
    // that read leaves no following cell/trial to observe it; the return fence must still win.
    const read = vi.fn(() => {
      abort.abort();
      return 125;
    });
    Object.defineProperty(heights, 8 * 14 + 8, { get: read });
    const found = enumerateFrontagePlacements({ ...ground, heightsMm: heights }, request, {
      signal: abort.signal,
      observe: () => ({ finish }),
    });
    expect(read).toHaveBeenCalledTimes(1);
    expect(found).toEqual({
      complete: false,
      outcome: { kind: "Cancelled", reason: "Aborted" },
      placements: [],
    });
    expect(finish).toHaveBeenCalledWith("cancelled", "Aborted", {
      "scenurgy.frontage.trials": 3,
      "scenurgy.frontage.cells": 38,
      "scenurgy.frontage.placements": 0,
    });
  });
});
