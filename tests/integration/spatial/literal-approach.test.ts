import { canonicalJson, type Vec3 } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import type { RoadNetworkDemand } from "@scenurgy/generation/routes/road-network";
import type { BearingCandidate } from "@scenurgy/settlement-pack/transport/bearing-chain";
import { extractBearingSource } from "@scenurgy/settlement-pack/transport/bearing-source";
import {
  proposeLiteralElevatedApproach,
  type LiteralApproachDemand,
  type LiteralApproachSurvey,
} from "@scenurgy/settlement-pack/transport/literal-approach";
import {
  literalRoadCapability,
  literalRoadDraft,
  literalRoadMembers,
  restoreLiteralRoadGroup,
  type LiteralRoadObservation,
} from "@scenurgy/settlement-pack/transport/literal-world";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { id, profiles, scene, signal, type Sample } from "./literal-world-fixture";

const runs = [
  {
    length: 24000,
    rise: 3000,
    grade: 140,
    caps: [
      [14000, 16000],
      [20000, 22000],
    ],
  },
  {
    length: 24000,
    rise: 4500,
    grade: 200,
    caps: [
      [10000, 12000],
      [18000, 20000],
    ],
  },
] as const;

async function district(p: Sample) {
  const run = p.axis === 2 ? runs[0] : runs[1];
  const old = await scene(p);
  const { journal, genesis, kit, selection } = old;
  const live = old.reader(journal);
  const installed = new InstalledLayoutRegistry([literalRoadCapability(kit, live.ports)]);
  const written = await installed.handle(
    journal,
    literalRoadDraft(journal.head(), id("origin-approach"), selection),
    signal,
  );
  if (written.kind !== "Committed") throw Error("Missing retained approach");
  const members = literalRoadMembers(written.outcome.hash);
  const checkpoint = journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(genesis, structuredClone(checkpoint));
  const capture: { actual?: LiteralRoadObservation } = {};
  const actual = await restoreLiteralRoadGroup(
    cold,
    kit,
    members.wedge,
    old.reader(cold, (obs) => {
      capture.actual = obs;
      return obs;
    }).ports,
    signal,
  );
  if (!actual || !capture.actual) throw Error("Missing authentic independently verified source");
  const [wedge, landing] = actual;
  const original = capture.actual;
  const frame = original.pavement.frame;
  const context = await old.frame(cold, signal);
  if (!context) throw Error("Missing full actual obstruction observation");
  const exit = { id: id("district-gate"), atMm: original.landingEndMm };
  const elevatedId = id("upper-start");
  const destination = id("upper-terminus");
  const rampId = id("rising-stock");
  const deckId = id("upper-stock");
  /** Advance the exact lattice in the held-out signed axis. All cap heights are
   * integral multiples of 125 mm on the independently inclined real new stock. */
  const station = (offset: number, delta: number): Vec3 => {
    const mm: [number, number, number] = [...exit.atMm];
    mm[p.axis] += p.sign * offset;
    mm[1] += delta;
    return mm;
  };
  const lifted = station(run.length, run.rise);
  const top = station(run.length + 8500, run.rise);
  const traffic = "forward";
  const support = { minCount: 2, maxGapMm: 14000 };
  const demand: LiteralApproachDemand = {
    transition: {
      owner: members.wedge,
      frame,
      gradePermille: selection.gradePermille,
      fromM: original.fromM,
      toMm: original.toMm,
      widthMm: original.widthMm,
      headroomMm: original.headroomMm,
      bedM: original.bedM,
    },
    entry: id("literal-lattice-contact"),
    exit,
    destination,
    landingThicknessMm: original.landingThicknessMm,
    district: {
      frame,
      stations: [
        { id: elevatedId, candidates: [{ atMm: lifted, cost: 0 }] },
        { id: destination, candidates: [{ atMm: top, cost: 0 }] },
        { id: exit.id, candidates: [{ atMm: exit.atMm, cost: 0 }] },
      ],
      corridors: [
        {
          lane: { id: rampId, from: exit.id, to: elevatedId, mode: "ramp", traffic },
          required: true,
          cost: 0,
          grounding: support,
        },
        {
          lane: { id: deckId, from: elevatedId, to: destination, mode: "level", traffic },
          required: true,
          cost: 0,
          grounding: support,
        },
      ],
      junctions: [],
      required: [],
      forbidden: [{ from: destination, to: exit.id }],
      widthMm: original.widthMm,
      headroomMm: original.headroomMm,
      thicknessMm: original.landingThicknessMm,
      gradePermille: run.grade,
      topologyLimit: 3,
      placementLimit: 10,
    },
  };
  /** Footings come from independent indexed soil in the retained Site at these exact
   * positions, not from a generated plate, a novel land claim or a cap sample. */
  function candidates(lane: RoadNetworkDemand["links"][number]): readonly BearingCandidate[] {
    const ramp = lane.id === rampId;
    if (!ramp && lane.id !== deckId) return [];
    const slots = ramp
      ? run.caps
      : ([
          [run.length + 2000, run.length + 3000],
          [run.length + 6000, run.length + 7000],
        ] as const);
    const grade = (offset: number) => (ramp ? (offset * run.rise) / run.length : run.rise);
    return slots.map(([a, b], i) => {
      const request = {
        frame,
        kind: "column" as const,
        id: id((ramp ? "ramp" : "deck") + "-leg-" + String(i)),
        deckId: lane.id,
        foundationId: original.soil.id,
        fromMm: station(a, grade(a) - original.landingThicknessMm),
        toMm: station(b, grade(b) - original.landingThicknessMm),
        groundMm: original.bedM * 1000,
        widthMm: 750,
      };
      const root = extractBearingSource(request, original.soil);
      if (root.kind !== "Patch") throw Error("Missing real retained grade support");
      return { request, foundation: root.foundation, cost: 0, pinned: true };
    });
  }
  const survey: LiteralApproachSurvey = {
    retained: {
      from: original.pavement,
      to: { id: members.landing, frame, ...landing.mesh },
      foundation: original.soil,
      ...(original.obstacles && { obstacles: original.obstacles }),
    },
    wedge: { id: members.wedge, frame, ...wedge.mesh },
    elevated: {
      // The signed old Site may include its outer skirt. Charge all independently
      // observed occupied ranges before saying the selected new corridor has none.
      // The ordinary route verifier independently tests actual surfaces and heights.
      admits(network) {
        const occupied = cold.read().occupancy(frame, 5);
        const known = new Set([selection.source, members.wedge, members.landing]);
        if (
          network.frame !== frame ||
          occupied.reservations.length ||
          occupied.assets.length !== known.size ||
          occupied.assets.some(({ owner }) => !known.has(owner))
        )
          return false;
        const stops = new Map(network.stops.map(({ id, atMm }) => [id, atMm]));
        return network.links.every((piece) => {
          const a = stops.get(piece.from),
            b = stops.get(piece.to);
          if (!a || !b) return false;
          return context.obstructed.every(({ span }) =>
            ([0, 2] as const).some(
              (k) =>
                span.max[k] < (Math.min(a[k], b[k]) - network.widthMm / 2) / 1000 ||
                span.min[k] > (Math.max(a[k], b[k]) + network.widthMm / 2) / 1000,
            ),
          );
        });
      },
      candidates,
      beds: () => [],
    },
  };
  return { demand, survey, cold, checkpoint, members, rampId, deckId, run, selection };
}

it.each(profiles)(
  "follows real retained pavement into separately supported elevated stock at $pitch m pitch",
  async (p) => {
    const a = await district(p);
    const result = proposeLiteralElevatedApproach(a.demand, a.survey, signal);
    if (result.kind !== "Verified") throw Error(canonicalJson(result));
    expect(result.literal).toEqual({ pavement: a.selection.source, wedge: a.members.wedge });
    expect(result.path).toEqual([a.members.landing, a.rampId, a.deckId]);
    expect(
      result.district.supports.map(({ lane, proof }) => [lane, proof.bearings.length]),
    ).toEqual(
      [
        [a.deckId, 2],
        [a.rampId, 2],
      ].sort(([x], [y]) => String(x).localeCompare(String(y))),
    );
    expect(
      result.district.supports.flatMap(({ proof }) =>
        proof.bearings.map(({ evidence }) => evidence.foundation),
      ),
    ).toEqual(Array(4).fill(a.selection.source));
    const ramp = result.district.value.network.links.find(({ id: owner }) => owner === a.rampId);
    expect(ramp?.mesh.geometry.indices).not.toEqual(ramp?.mesh.collision.indices);
    const stops = new Map(result.district.value.network.stops.map(({ id, atMm }) => [id, atMm]));
    const top = ramp && stops.get(ramp.to);
    expect((top?.[1] ?? 0) - a.demand.exit.atMm[1]).toBe(a.run.rise);
    expect(Math.abs((top?.[p.axis] ?? 0) - a.demand.exit.atMm[p.axis])).toBe(a.run.length);
    expect(
      proposeLiteralElevatedApproach(
        {
          ...a.demand,
          district: {
            ...a.demand.district,
            gradePermille: Math.ceil((a.run.rise * 1000) / a.run.length) - 1,
          },
        },
        a.survey,
        signal,
      ).kind,
    ).not.toBe("Verified");
    expect(a.cold.captureRootCheckpoint()).toEqual(a.checkpoint);
  },
);

it("rejects two plausible links when the one measured ramp footing lacks native support, and a true reverse bypass", async () => {
  const a = await district(profiles[1]);
  const negative: LiteralApproachSurvey = {
    ...a.survey,
    elevated: {
      ...a.survey.elevated,
      candidates(lane, network) {
        const options = a.survey.elevated.candidates(lane, network);
        if (lane.id !== a.rampId) return options;
        return options.map((option, i) =>
          i
            ? option
            : {
                ...option,
                foundation: {
                  ...option.foundation,
                  collision: {
                    ...option.foundation.collision,
                    positions: option.foundation.collision.positions.map((v, j) =>
                      j % 3 === 1 ? v - 0.125 : v,
                    ),
                  },
                },
              },
        );
      },
    },
  };
  expect(proposeLiteralElevatedApproach(a.demand, negative, signal)).toMatchObject({
    kind: "Unresolved",
    district: { kind: "Unknown", reason: "SearchExhausted" },
  });

  const l = a.survey.retained.to;
  expect(
    proposeLiteralElevatedApproach(
      a.demand,
      {
        ...a.survey,
        retained: {
          ...a.survey.retained,
          to: {
            ...l,
            collision: {
              ...l.collision,
              positions: l.collision.positions.map((v, i) => (i % 3 === 1 ? v + 0.125 : v)),
            },
          },
        },
      },
      signal,
    ),
  ).toEqual({ kind: "Rejected", reason: "LiteralContact" });
  const reverse = {
    ...a.demand,
    district: {
      ...a.demand.district,
      corridors: a.demand.district.corridors.map((corridor) => ({
        ...corridor,
        lane: { ...corridor.lane, traffic: "both" as const },
      })),
    },
  };
  // Both render/native chains really admit reverse traffic if it is allowed.
  expect(
    proposeLiteralElevatedApproach(
      {
        ...reverse,
        district: {
          ...reverse.district,
          forbidden: [],
          required: [{ from: reverse.destination, to: reverse.exit.id }],
        },
      },
      a.survey,
      signal,
    ),
  ).toMatchObject({
    kind: "Verified",
    district: {
      value: {
        evidence: {
          paths: [
            [a.deckId, a.rampId],
            [a.rampId, a.deckId],
          ],
        },
      },
    },
  });
  expect(proposeLiteralElevatedApproach(reverse, a.survey, signal)).toMatchObject({
    kind: "Unresolved",
    district: { kind: "Rejected", reason: "Topology" },
  });
  expect(a.cold.captureRootCheckpoint()).toEqual(a.checkpoint);
});
