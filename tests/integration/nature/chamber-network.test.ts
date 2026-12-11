import { parseDurableId, parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { verifyChamberNetwork } from "@scenurgy/nature-pack";
import type {
  ChamberNetworkQuery,
  ChamberFootprint,
  SubtractiveVolume,
  VoxelBox,
} from "@scenurgy/nature-pack";
import { describe, expect, it } from "vitest";
import { withNativeContacts } from "../physics/native-contact-chamber";
import { build, frame, rock } from "./volume-fixture";

type Rect = readonly [number, number, number, number];
const id = (s: string) => parseLocalId(s, "/fixture");
const box = ([x, z, xx, zz]: Rect): VoxelBox => ({ min: [x, 1, z], max: [xx, 4, zz] });
const room = (name: string, [x, z, xx, zz]: Rect): ChamberFootprint => ({
  id: id(name),
  min: [x, z],
  max: [xx, zz],
});
/** @param named - Distinct requested room footprints, not an adjacency oracle for the verifier.
 * @param cuts - Proposed corridor boxes, including bends, without any mapped endpoint identities.
 * @param size - Finite grid in XYZ. @param cellMm - Uniform cell metric for this section.
 * @returns A closed independent surveyed rock section, and a separate query in the same frame. */
function offer(
  named: readonly ChamberFootprint[],
  cuts: readonly Rect[],
  size: Vec3,
  cellMm = 1000,
) {
  const q: SubtractiveVolume = {
    frame,
    sourcePin: "d".repeat(64),
    originMm: [-10000, -6000, 1750],
    cellMm,
    size,
    columns: Array.from({ length: size[0] * size[2] }, () => size[1]),
    protected: [],
    protectedComplete: true,
    voids: [...named.map(({ min, max }): Rect => [...min, ...max]), ...cuts].map(box),
  };
  const r: ChamberNetworkQuery = {
    frame,
    sourcePin: q.sourcePin,
    chambers: named,
    floorCell: 1,
    ceilingCell: 4,
    widthMm: 2400,
    heightMm: 2400,
  };
  return { q, r };
}
const nodes = [
  room("A", [1, 11, 7, 17]),
  room("B", [9, 11, 15, 17]),
  room("C", [9, 2, 15, 8]),
  room("D", [17, 2, 23, 8]),
  room("E", [17, 11, 23, 17]),
  room("F", [25, 2, 31, 8]),
];
const cuts: readonly Rect[] = [
  [7, 12, 9, 15],
  [10, 8, 13, 11],
  [15, 3, 17, 6],
  [18, 8, 21, 11],
  [15, 12, 17, 15],
  [23, 3, 25, 6],
];
const release = () => {
  const { q, r } = offer(nodes, cuts, [32, 5, 19]);
  return {
    q,
    r: {
      ...r,
      cycles: { min: 1, max: 1 },
      relations: [{ kind: "through", from: id("A"), through: id("B"), to: id("F") }] as const,
    },
  };
};

describe("recovered chamber and passage topology", () => {
  it("reads all six realized 6 m rooms and their independent cycle, then physically sweeps each measured link", async () => {
    const { q, r } = release(),
      mesh = build(q),
      observed: string[] = [];
    const cert = verifyChamberNetwork(q, r, mesh, {
      observe: (name) => ({
        finish: (outcome) => {
          observed.push(name + ":" + outcome);
        },
      }),
    });
    expect(cert.kind).toBe("Verified");
    if (cert.kind !== "Verified") throw Error(JSON.stringify(cert));
    // These edge identities and the bottleneck are fixture-side expectations; the classifier is
    // given neither this list nor a corridor-to-room map. It reads both final triangle streams.
    expect(cert.graph.nodes).toEqual(["A", "B", "C", "D", "E", "F"]);
    expect(cert.graph.edges.map((e) => e.from + e.to).sort()).toEqual([
      "AB",
      "BC",
      "BE",
      "CD",
      "DE",
      "DF",
    ]);
    expect(cert.cycleRank).toBe(1);
    expect(observed).toEqual(["nature.volume.verify_network:ok"]);
    // Centres are on the actual floor. Lift a separate native capsule just clear of contact;
    // raycast the floor independently so a sweep passing over a gap cannot count as support.
    await withNativeContacts(
      {
        frame,
        bodies: [{ owner: rock, contact: mesh.collision }],
        covered: { min: [-10, -6, 1.75], max: [22, -1, 20.75] },
        profile: { radius: 1.15, height: 2.4, endpointError: 1e-5, maxDistance: 40 },
      },
      (native) => {
        const lift = ([x, y, z]: Vec3): Vec3 => [x, y + 1.22, z];
        for (const edge of cert.routes) {
          for (const [i, p] of edge.floorPath.entries()) {
            const [x, y, z] = p;
            const floor = native.ray([x, y + 0.2, z], [x, y - 0.2, z]);
            expect(floor.kind).toBe("Hit");
            if (floor.kind === "Hit") expect(floor.position[1]).toBeCloseTo(y, 4);
            const previous = edge.floorPath[i - 1];
            if (!previous) continue;
            expect(native.sweep(lift(previous), lift(p)).kind).toBe("Clear");
            expect(native.sweep(lift(p), lift(previous)).kind).toBe("Clear");
          }
        }
      },
    );
  });

  it("finds an added bent bypass in real cuts, without any declared extra edge", () => {
    const { q, r } = release(),
      extra: readonly Rect[] = [
        [2, 3, 5, 11],
        [2, 3, 9, 6],
      ],
      bypass = { ...q, voids: [...q.voids, ...extra.map(box)] },
      mesh = build(bypass);
    expect(verifyChamberNetwork(bypass, r, mesh)).toEqual({ kind: "Rejected", reason: "Bypass" });
    // Omitting the waypoint does not hide the additional physical cycle; after relaxing ONLY
    // the independent cycle bound the solver receives the actual seventh, bent A→C link.
    const noCut = { ...offer(nodes, cuts, q.size).r, cycles: r.cycles };
    expect(verifyChamberNetwork(bypass, noCut, mesh)).toEqual({
      kind: "Rejected",
      reason: "CycleCount",
    });
    const report = verifyChamberNetwork(bypass, { ...noCut, cycles: { min: 2, max: 2 } }, mesh);
    expect(report.kind).toBe("Verified");
    if (report.kind === "Verified")
      expect(
        report.routes.find((e) => e.from === "A" && e.to === "C")?.floorPath.length,
      ).toBeGreaterThan(2);
    // A bypass only in the independently welded contact stream, or only in visible rock, must
    // be rejected *before* attaching any graph evidence to the original candidate.
    const original = build(q);
    expect(verifyChamberNetwork(q, r, { ...original, collision: mesh.collision })).toEqual({
      kind: "Rejected",
      reason: "ContactBoundary",
    });
    expect(verifyChamberNetwork(q, r, { ...original, geometry: mesh.geometry })).toEqual({
      kind: "Rejected",
      reason: "RenderBoundary",
    });
  });

  it("retains two parallel portals after rotation, signed translation and changes of room names/order", () => {
    const transpose = ([x, z, xx, zz]: Rect): Rect => [z, x, zz, xx];
    const named = [
      room("platform", transpose([1, 2, 5, 10])),
      room("workshop", transpose([11, 2, 15, 10])),
    ].reverse();
    const lanes: readonly Rect[] = [
      [5, 2, 11, 4],
      [5, 7, 11, 9],
    ];
    const { q, r } = offer(named, lanes.map(transpose), [12, 5, 16]);
    const variant = {
      ...q,
      originMm: [-17250, 1250, -12500] as Vec3,
      voids: [...q.voids].reverse(),
    };
    const query = { ...r, widthMm: 2000, cycles: { min: 1, max: 1 } };
    const pair = { kind: "passageCount", from: id("workshop"), to: id("platform") } as const;
    const geometry = build(variant);
    expect(
      verifyChamberNetwork(
        variant,
        { ...query, relations: [{ ...pair, min: 0, max: 1 }] },
        geometry,
      ),
    ).toEqual({ kind: "Rejected", reason: "PassageCount" });
    const cert = verifyChamberNetwork(
      variant,
      { ...query, relations: [{ ...pair, min: 2, max: 2 }] },
      geometry,
    );
    expect(cert.kind).toBe("Verified");
    if (cert.kind === "Verified") {
      expect(new Set(cert.graph.edges.map((e) => e.id)).size).toBe(2);
      expect(cert.graph.edges.map((e) => [e.from, e.to])).toEqual([
        ["platform", "workshop"],
        ["platform", "workshop"],
      ]);
      expect(cert.routes.every((e) => e.floorPath.every((p) => p[1] === 2.25))).toBe(true);
    }
    // Reversing both input enumerations does not change the graph, paths, or native geometry.
    const swapped = { ...variant, voids: [...variant.voids].reverse() };
    expect(
      verifyChamberNetwork(swapped, { ...query, chambers: [...named].reverse() }, build(swapped)),
    ).toEqual(cert);
  });

  it("never proves an exclusive route across unmeasured levels, outside voids or ambiguous junctions", () => {
    const { q, r } = release();
    const other = (change: Partial<SubtractiveVolume>) => {
      const grant = { ...q, ...change };
      return verifyChamberNetwork(grant, r, build(grant));
    };
    // One neighboring air pocket below the nominated level invalidates this *closed-section*
    // negative proof. A finite picture of the nominal room graph is not a seal against escape.
    expect(other({ voids: [...q.voids, { min: [3, 0, 12], max: [4, 1, 13] }] })).toEqual({
      kind: "Unknown",
      reason: "UnsupportedVoid",
    });
    expect(other({ voids: [...q.voids, box([0, 12, 2, 14])] })).toEqual({
      kind: "Unknown",
      reason: "UnsupportedVoid",
    });
    expect(other({ voids: [...q.voids, box([3, 1, 5, 2])] })).toEqual({
      kind: "Unknown",
      reason: "UnresolvedPassage",
    });
    // Sever just the A–B connection. Both rooms remain real, but A is disconnected, so a
    // statement that every A–F route includes B would otherwise be vacuously true.
    expect(other({ voids: q.voids.filter((_, i) => i !== nodes.length) })).toEqual({
      kind: "Rejected",
      reason: "Disconnected",
    });
    const mesh = build(q);
    expect(
      verifyChamberNetwork(q, { ...r, frame: parseDurableId("alien:frame", "") }, mesh),
    ).toEqual({ kind: "Rejected", reason: "Provenance" });
    expect(verifyChamberNetwork(q, r, mesh, { maxFaces: 1 })).toEqual({
      kind: "BudgetExceeded",
      reason: "Budget",
    });
    expect(verifyChamberNetwork(q, { ...r, heightMm: 3001 }, mesh)).toEqual({
      kind: "Rejected",
      reason: "RoomFootprint",
    });
  });

  it("does not collapse a loop inside one apparent connector into a single edge", () => {
    // This component has exactly two room contacts of adequate width. Nevertheless its branches
    // surround a solid island. Counting its two endpoint labels alone would incorrectly report
    // a tree; make the caller refine the junction roles instead.
    const named = [room("depot", [1, 4, 4, 8]), room("dock", [14, 4, 17, 8])];
    const loop: readonly Rect[] = [
      [4, 5, 7, 7],
      [6, 2, 8, 10],
      [6, 2, 12, 4],
      [6, 8, 12, 10],
      [10, 2, 12, 10],
      [11, 5, 14, 7],
    ];
    const { q, r } = offer(named, loop, [18, 5, 12]);
    expect(verifyChamberNetwork(q, { ...r, widthMm: 1000 }, build(q))).toEqual({
      kind: "Unknown",
      reason: "UnresolvedPassage",
    });
  });

  it("refuses invalid or overlapping roles and stale scope without interpreting them as connectivity", () => {
    const { q, r } = release(),
      mesh = build(q),
      first = nodes[0];
    if (!first) throw Error("Fixture room missing");
    const faults: readonly ChamberNetworkQuery[] = [
      { ...r, chambers: [] },
      { ...r, chambers: [first, first] },
      { ...r, relations: [{ kind: "through", from: id("A"), to: id("A"), through: id("Q") }] },
      { ...r, cycles: { min: 2, max: 1 } },
      { ...r, floorCell: 0 },
    ];
    for (const fault of faults)
      expect(verifyChamberNetwork(q, fault, mesh)).toEqual({
        kind: "Unknown",
        reason: "NetworkScope",
      });
    expect(
      verifyChamberNetwork(q, { ...r, chambers: [...nodes, { ...first, id: id("other") }] }, mesh),
    ).toEqual({ kind: "Rejected", reason: "RoomFootprint" });
    expect(
      verifyChamberNetwork(q, { ...r, chambers: Array.from({ length: 33 }, () => first) }, mesh),
    ).toEqual({ kind: "BudgetExceeded", reason: "Budget" });
    const controller = new AbortController();
    controller.abort(Error("Topology cancelled"));
    expect(() => verifyChamberNetwork(q, r, mesh, { signal: controller.signal })).toThrow(
      "Topology cancelled",
    );
  });

  it("matches the exact metric-width oracle on 108 demands on independently materialized sections", () => {
    // Vary cell scale, lateral port position, number of free columns and a ±1 mm threshold.
    // In this one-link family clearance follows directly from the observed corridor's true width.
    for (const scale of [250, 500, 1000])
      for (const w of [1, 2, 3])
        for (const lateral of [1, 2, 3, 4]) {
          const left = room("loading", [1, 1, 4, 8]),
            right = room("storage", [8, 1, 11, 8]);
          const { q, r } = offer([left, right], [[4, lateral, 8, lateral + w]], [12, 5, 9], scale);
          const mesh = build(q);
          for (const delta of [-1, 0, 1]) {
            const cert = verifyChamberNetwork(
              q,
              { ...r, widthMm: w * scale + delta, heightMm: 2 * scale },
              mesh,
            );
            expect(cert.kind === "Verified", JSON.stringify({ scale, w, lateral, delta })).toBe(
              delta <= 0,
            );
          }
        }
  });
});
