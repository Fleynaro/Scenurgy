import { expect } from "vitest";
import { bridgeFields } from "@scenurgy/routes-pack/bridges";
import {
  admitRoad,
  buildInterchange,
  buildRoadway,
  checkRoadJoin,
  measuredWidth,
  roadFields,
  roadSettings,
} from "@scenurgy/routes-pack/roadway";
import { covers } from "@scenurgy/generation/routes/coverage";
import { clippedPatchElevation, type Face, type Point } from "@scenurgy/generation/routes/mesh";
import { literalScale as L, literalTick } from "@scenurgy/settlement-pack/transport/literal-exact";
import { frontierSide } from "@scenurgy/settlement-pack/frontier";
import type { SiteGeometry } from "@scenurgy/settlement-pack";
import type { SiteContactSource } from "../../../apps/client/rendering/site/physical-surfaces";
import { splitWetCourse } from "../../../apps/client/rendering/site/transport/streams";
import { normalizeNativeDemand } from "../../../apps/client/composition/transport/native-connect-contract";
import {
  box,
  full,
  Survey,
  sectionPiece,
  type Section,
} from "../../../apps/client/composition/transport/collector-span/native";

const seat = 0.75,
  freeboard = 0.125;
const thickness = roadFields.thickness[0],
  depth = bridgeFields.depth[0];

/** The test starts AFTER inspection of both real hub and terminal cuts in
 * collector-banks. Never turn an outward dry rim into a claim on the river.
 * The detached comparison neither creates a land mesh nor stages a writer.
 * @param s - Actual flat collector cross-section in the middle page.
 * @param views - Cold near and far pages, in the identical local frame.
 * @param body - Original physical surface; never cooked from a display LOD.
 * @param middle - Station where the named course crosses the collector line.
 * @param project - Project existing water triangles for area coverage alone.
 * @param signal - Caller lifetime for all native builds.
 */
export async function compareCollectorReach(
  s: Section,
  views: readonly [SiteGeometry, SiteGeometry],
  body: SiteContactSource,
  middle: number,
  project: (f: Face) => Face,
  signal: AbortSignal,
) {
  const pitch = 2 * (s.lane + s.walk);
  const outer = (frontierSide * pitch) / 2,
    rim = outer - pitch;
  const gap = box(s, -rim, rim),
    band = box(s, middle - 0.5, middle + 0.5);
  const seatAt = (inset: number) => [
    box(s, -rim + inset, -rim + inset + seat),
    box(s, rim - inset - seat, rim - inset),
  ];
  let measured: { runs: number[]; peak: number } | undefined;
  const source = new Survey();
  for (const detail of views) {
    const wet = splitWetCourse(detail, body, signal);
    if (!wet) throw Error("No original wet course");
    const fluid = source.read(wet.fluid, gap);
    if (!fluid) throw Error("Unmeasurable water");
    expect(full(fluid.faces.map(project), band, 0)).toBe(true);
    const peak =
      Math.max(...fluid.faces.flatMap((f) => clippedPatchElevation(f, gap)?.max ?? [])) / L;
    expect(peak).toBe(0);
    // Conservative available run, not cell-to-cell distance. Require the
    // entire width of every next 125 mm interval to be dry and level.
    for (const channel of [wet.ground.geometry, wet.ground.collision]) {
      const ground = source.read(channel, gap);
      if (!ground) throw Error("Unmeasurable bank");
      const dry = (area: typeof gap) =>
        !fluid.faces.some((f) => clippedPatchElevation(f, area)) && full(ground.faces, area, s.bed);
      expect(seatAt(0).every(dry)).toBe(true);
      const observed = [1, -1].map((d) => {
        let length = 0;
        for (let k = 1; k <= 16 * rim; k++) {
          const next = k / 8;
          if (!dry(d === 1 ? box(s, -rim + length, -rim + next) : box(s, rim - next, rim - length)))
            break;
          length = next;
        }
        return length;
      });
      expect(observed).toEqual(s.axis === 2 ? [33.375, 7.875] : [27.625, 10.25]);
      measured = { runs: observed, peak };
    }
  }
  if (!measured) throw Error("Missing independent measurements");
  const { runs, peak } = measured;
  expect([thickness, depth]).toEqual([0.12, 0.2]);
  const road = roadSettings({
    course: "concrete",
    lanes: 2,
    laneWidth: s.lane,
    walkLeft: s.walk,
    walkRight: s.walk,
    shoulder: 0,
    curb: 0,
    thickness,
    gradeLimit: 0.05,
    edgeLine: 0,
    reflectorPitch: 0,
    doubleLine: 0,
    gap: 0,
    crackDensity: 0,
    stripe: 0.12,
  });
  // At a 0 datum, 400 mm more height is needed even before reserving
  // actual abutments. Cubic grading has peak slope 1.5 times the mean.
  const rise = peak + freeboard + thickness + depth - s.top;
  const short = Math.min(...runs) - seat;
  expect((1.5 * rise) / road.gradeLimit).toBeCloseTo(12, 6);
  expect(() => {
    admitRoad({ length: short, rise, easing: 1 }, road);
  }).toThrow(/grade/);
  const point = (station: number, y: number): Point =>
    s.axis === 0 ? [station, y, s.center] : [s.center, y, station];
  const link = (end: number, y: number, lod: 0 | 1 | 2) =>
    buildInterchange(
      {
        nodes: [
          { id: "a", at: point(-end, y) },
          { id: "b", at: point(end, y) },
        ],
        edges: [
          {
            id: "span",
            from: "a",
            to: "b",
            bridge: { depth, piers: 0, girderCount: 0, girderDepth: 0, railHeight: 0, railRows: 0 },
          },
        ],
      },
      road,
      lod,
      signal,
    );
  // Keep even the test's nominal top above the minimum after packing.
  // This prospective design starts at a four-way hub, not the authorized
  // dry tip. It would occupy BOTH existing flat stations, which is illegal.
  const raised = Math.ceil((s.top + rise) * 128) / 128;
  const length = Math.ceil((1.5 * (raised - s.top)) / road.gradeLimit);
  expect(length).toBe(13);
  expect(length - pitch + seat).toBeLessThanOrEqual(Math.min(...runs));
  const deckEnd = outer - length;
  expect(2 * deckEnd).toBe(s.axis === 2 ? 42 : 46);
  for (const lod of [0, 1, 2] as const) {
    const survey = new Survey();
    survey.remaining = source.remaining;
    const flush = await link(rim, s.top, lod);
    const bottom = Math.fround(s.top - thickness - depth);
    const geometry = flush.meshes.find((q) => q.material === "routes:slab");
    if (!geometry) throw Error("Missing deck");
    expect(flush.contact.length / 3).toBeLessThan(65536);
    const shell = survey.read(geometry, gap);
    const physical = survey.read(
      {
        positions: flush.contact,
        indices: Uint16Array.from({ length: flush.contact.length / 3 }, (_, i) => i),
      },
      gap,
    );
    if (!shell || !physical) throw Error("Missing flush span");
    expect(
      flush.ports.map((p) =>
        measuredWidth(flush.contact, { first: 0, last: flush.contact.length }, p),
      ),
    ).toEqual([2 * s.lane, s.walk, s.walk, 2 * s.lane, s.walk, s.walk]);
    // An over-budget surface is NOT a geometric rejection. Inspect only
    // three counterexamples to clearance; do not issue partial proof.
    expect(
      covers(physical.faces, {
        normal: 1,
        sign: -1,
        plane: bottom * L,
        u: 0,
        v: 2,
        u0: gap.x0,
        u1: gap.x1,
        v0: gap.z0,
        v1: gap.z1,
      }),
    ).toBe("Budget");
    for (const area of [...seatAt(0), band]) {
      expect(full(physical.faces, area, s.top)).toBe(true);
      expect(full(physical.faces, area, bottom, -1)).toBe(true);
      expect(full(shell.faces, area, bottom, -1)).toBe(true);
    }
    expect(bottom).toBeCloseTo(-0.275, 6);
    const proposal = await link(deckEnd, raised, lod);
    const bed = Math.fround(raised - thickness - depth);
    const deck = sectionPiece(proposal, { ...s, top: raised, bed }, survey, {
      id: "span",
      under: Math.fround(raised - thickness),
    });
    if (!deck) throw Error("Unmeasurable proposed deck");
    expect([deck.low, deck.high]).toEqual([-deckEnd, deckEnd]);
    expect(bed - peak).toBeGreaterThan(freeboard);
    // The soil underneath remains level at ZERO; the new underside would
    // float without support while a 120 mm ramp would cut into the old bed.
    expect(s.top - thickness).toBeLessThan(s.bed);
    expect(bed).toBeGreaterThan(s.bed);
    for (const d of [1, -1]) {
      const ramp = await buildRoadway(
        {
          length,
          origin: point(-d * outer, s.top),
          heading: (s.axis === 0 ? 90 : 0) + (d > 0 ? 0 : 180),
          rise: raised - s.top,
          easing: 1,
        },
        road,
        lod,
        signal,
      );
      const starts = ramp.ports.filter((p) => p.id.startsWith("start"));
      expect(starts.map((p) => p.width)).toEqual([2 * s.lane, s.walk, s.walk]);
      expect(
        starts.every((p) => Math.fround(p.center[s.axis]) === -d * outer && p.center[1] === s.top),
      ).toBe(true);
      const ports = ramp.ports.filter((p) => p.id.startsWith("end"));
      expect(checkRoadJoin(ports, d === 1 ? deck.first : deck.last).ok).toBe(true);
      for (const port of ramp.ports)
        expect(measuredWidth(ramp.contact, { first: 0, last: ramp.contact.length }, port)).toBe(
          port.width,
        );
    }
  }
  // Neither a matching profile nor a detached indexed deck supplies this
  // missing authority. Current wet admission requires exact analytic ticks
  // and level approaches; the legacy writer also restricts width AND scope.
  expect(literalTick(raised - thickness)).toBeUndefined();
  const legacy = (width: number, row: number) =>
    normalizeNativeDemand([row, 2, row, 4, width, 2750, 50]);
  expect(legacy(4000, 1)).toBeDefined();
  expect(legacy(pitch * 1000, 1)).toBeUndefined();
  expect(legacy(4000, -19)).toBeUndefined();
}
