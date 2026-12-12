import { canonicalJson, parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import type { RoadNetworkDemand } from "@scenurgy/generation/routes/road-network";
import type { BearingCandidate } from "@scenurgy/settlement-pack/transport/bearing-chain";
import { extractBearingSource } from "@scenurgy/settlement-pack/transport/bearing-source";
import type {
  LiteralApproachDemand,
  LiteralApproachSurvey,
} from "@scenurgy/settlement-pack/transport/literal-approach";
import {
  literalRoadCapability,
  literalRoadDraft,
  literalRoadMembers,
  restoreLiteralRoadGroup,
  type LiteralRoadObservation,
} from "@scenurgy/settlement-pack/transport/literal-world";
import {
  installLiteralElevation,
  literalElevationCapability,
  literalLiftDraft,
  type LiteralLiftPorts,
  type LiteralLiftRole,
} from "@scenurgy/settlement-pack/transport/literal-elevation";
import { habitatSitePack, layeredRoadSitePack } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { id, scene, signal, type RootAddress, type Sample } from "./literal-world-fixture";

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

export async function district(
  p: Sample,
  installation?: Awaited<ReturnType<typeof installLiteralElevation>>,
  address?: RootAddress,
) {
  const run = p.axis === 2 ? runs[0] : runs[1];
  const old = await scene(p, installation, address);
  const { journal, genesis, kit, selection } = old;
  const live = old.reader(journal);
  const installed = new InstalledLayoutRegistry([
    installation
      ? literalElevationCapability(kit, {
          literal: live.ports,
          permit() {
            throw Error("A literal connection must not consult the lift grant");
          },
          observe() {
            throw Error("A literal connection must not measure the lift");
          },
        })
      : literalRoadCapability(kit, live.ports),
  ]);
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
  return { demand, survey, cold, checkpoint, members, rampId, deckId, run, selection, old };
}

export const liftRoles = [
  { role: parseLocalId("incline", ""), kind: "lane" },
  { role: parseLocalId("upper", ""), kind: "lane" },
  ...["incline-a", "incline-b", "upper-a", "upper-b"].map((name) => ({
    role: parseLocalId(name, ""),
    kind: "bearing" as const,
  })),
] satisfies readonly LiteralLiftRole[];

export async function mounted(
  p: Sample,
  installation?: Awaited<ReturnType<typeof installLiteralElevation>>,
  address?: RootAddress,
) {
  const kit =
    installation ?? (await installLiteralElevation([habitatSitePack, layeredRoadSitePack]));
  const a = await district(p, kit, address);
  const selection = {
    wedge: a.members.wedge,
    review: "signed-grade-nomination",
    gradePermille: a.run.grade,
  };
  const before = a.cold.captureRootCheckpoint();
  const request = literalLiftDraft(a.cold.head(), id("perform-measured-lift"), selection);
  function use(host: WorldJournal, failure?: "native-foot" | "prior-rim" | "foreign-grant") {
    let permits = 0,
      reads = 0;
    const literal = a.old.reader(host, (source, count) => {
      if (failure !== "prior-rim" || count !== 2) return source;
      return {
        ...source,
        pavement: {
          ...source.pavement,
          collision: {
            ...source.pavement.collision,
            positions: source.pavement.collision.positions.map((v, k) =>
              k % 3 === 1 ? v + 0.125 : v,
            ),
          },
        },
      };
    });
    const ports: LiteralLiftPorts = {
      literal: literal.ports,
      permit(actual, snapshot, prior) {
        permits++;
        if (
          canonicalJson(actual) !== canonicalJson(selection) ||
          snapshot.head !== host.head() ||
          prior.source.owner !== a.selection.source ||
          prior.landing.owner !== a.members.landing ||
          prior.wedge.owner !== a.members.wedge
        )
          return undefined;
        return failure === "foreign-grant"
          ? [
              ...liftRoles.slice(0, -1),
              {
                role: parseLocalId("unreviewed-foot", ""),
                kind: "bearing",
              },
            ]
          : liftRoles;
      },
      async observe(actual, prior, slots, stopped) {
        reads++;
        if (
          canonicalJson(actual) !== canonicalJson(selection) ||
          prior.snapshot.head !== host.head()
        )
          return;
        const context = await a.old.frame(host, stopped);
        if (!context) return;
        const owners = new Map(slots.map(({ role, owner }) => [String(role), owner]));
        const ramp = owners.get("incline"),
          deck = owners.get("upper");
        if (!ramp || !deck) return;
        const district = {
          ...a.demand.district,
          forbidden: [],
          corridors: a.demand.district.corridors.map((row) => ({
            ...row,
            lane: { ...row.lane, id: row.lane.mode === "ramp" ? ramp : deck },
          })),
        };
        const origin = new Set([prior.source.owner, prior.wedge.owner, prior.landing.owner]);
        // The post-append iteration is read-only, and its allocated IDs came from
        // exact inherited receipts. Do not skip any other current physical owner.
        if (host.head().revision === before.head.revision + 1)
          for (const slot of slots) origin.add(slot.owner);
        const faultOnThisRead = failure === "native-foot" && reads === 2;
        return {
          district,
          exit: a.demand.exit.id,
          destination: a.demand.destination,
          survey: {
            admits(network) {
              const room = prior.snapshot.view.occupancy(prior.source.frame, 16);
              if (
                room.reservations.length ||
                room.assets.length !== origin.size ||
                room.assets.some(({ owner }) => !origin.has(owner))
              )
                return false;
              const centres = new Map(network.stops.map(({ id, atMm }) => [id, atMm]));
              return network.links.every((link) => {
                const start = centres.get(link.from),
                  end = centres.get(link.to);
                if (!start || !end) return false;
                return context.obstructed.every(({ span }) =>
                  ([0, 2] as const).some(
                    (k) =>
                      span.max[k] < (Math.min(start[k], end[k]) - network.widthMm / 2) / 1000 ||
                      span.min[k] > (Math.max(start[k], end[k]) + network.widthMm / 2) / 1000,
                  ),
                );
              });
            },
            beds: () => [],
            candidates(lane, network) {
              const sloped = lane.id === ramp;
              const inputs = a.survey.elevated.candidates(
                { ...lane, id: sloped ? a.rampId : a.deckId },
                network,
              );
              return inputs.flatMap((option, i) => {
                const name = (sloped ? "incline-" : "upper-") + (i ? "b" : "a");
                const owner = owners.get(name);
                if (!owner) return [];
                const request = { ...option.request, id: owner, deckId: lane.id };
                const bed = extractBearingSource(request, prior.observation.soil);
                if (bed.kind !== "Patch") return [];
                const foundation =
                  faultOnThisRead && !i
                    ? {
                        ...bed.foundation,
                        collision: {
                          ...bed.foundation.collision,
                          positions: bed.foundation.collision.positions.map((v, k) =>
                            k % 3 === 1 ? v - 0.125 : v,
                          ),
                        },
                      }
                    : bed.foundation;
                return [{ ...option, request, foundation }];
              });
            },
          },
        };
      },
    };
    return { ports, permits: () => permits, reads: () => reads, oldReads: literal.checks };
  }
  return { a, kit, request, selection, before, use };
}
