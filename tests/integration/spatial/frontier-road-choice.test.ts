import { expect, it } from "vitest";
import { canonicalHash, canonicalJson, type Vec3 } from "@scenurgy/contracts";
import {
  verifyRoadBearing,
  type RoadBearingRequest,
} from "@scenurgy/settlement-pack/transport/bearing";
import { extractBearingSource } from "@scenurgy/settlement-pack/transport/bearing-source";
import {
  proposeGroundedDistrictRoads,
  type GroundedDistrictRequest,
  type GroundedDistrictSurvey,
  type GroundedDistrictChoice,
} from "@scenurgy/settlement-pack/transport/grounded-district";
import {
  captureRoadChoice,
  recoverRoadChoice,
} from "@scenurgy/settlement-pack/transport/road-choice";
import { withNativeContacts } from "../physics/native-contact-chamber";

import { id, samples, pitch, read, retain, type Survey } from "./frontier-road-source";
const climb = id("terrace"),
  landing = id("turnout");

/** @param source - Measured lower street and solid exterior land.
 * @param alternate - Reverse supplier order and cost preference after recovery.
 * @returns A detached local road proposal. The street below is a protected
 * through-route, NOT a synthetic new lane or a turn onto this incline. */
function elevated(source: Survey, alternate = false) {
  const { land, frame, mm, mouth } = source;
  const start = id("base"),
    end = id("summit"),
    stop = id("crest");
  const station = (name: typeof start, x: number, y: number) => ({
    id: name,
    candidates: [{ atMm: mm(x, y, 0), cost: 0 }],
  });
  const demand: GroundedDistrictRequest = {
    frame,
    stations: [station(start, -15000, 5500), station(stop, 15000, 7000), station(end, 22500, 7000)],
    junctions: [],
    required: [{ from: start, to: end }],
    widthMm: 2500,
    headroomMm: 3000,
    thicknessMm: 500,
    gradePermille: 50,
    topologyLimit: 4,
    placementLimit: 16,
    corridors: [
      {
        lane: { id: climb, from: start, to: stop, mode: "ramp", traffic: "forward" },
        required: true,
        cost: 0,
        grounding: { minCount: 2, maxGapMm: 20000 },
      },
      {
        lane: { id: landing, from: stop, to: end, mode: "level", traffic: "both" },
        required: true,
        cost: 0,
        grounding: { minCount: 1, maxGapMm: 3000 },
      },
    ],
  };
  // On a 1:20 grade, a 2.5 m cap gains exactly 125 mm. Choosing these
  // stations puts both cap ends on the structural grid without quantizing
  // the soil, the 3.705 m street or any height in either input stream.
  const shoe = (
    name: string,
    lane: typeof climb,
    first: number,
    last: number,
    groundMm: number,
    cost: number,
    side = 0,
  ) => {
    const top = (x: number) => mm(x, lane === climb ? 5750 + x / 20 : 6500, side);
    const request: RoadBearingRequest = {
      id: id(name),
      deckId: lane,
      foundationId: land.id,
      frame,
      fromMm: top(first),
      toMm: top(last),
      kind: "column",
      widthMm: 1000,
      groundMm,
    };
    const patch = extractBearingSource(request, land);
    if (patch.kind !== "Patch") throw Error(canonicalJson(patch));
    return { request, foundation: patch.foundation, cost };
  };
  const west = shoe("birch", climb, -12500, -10000, 1000, alternate ? 7 : 0);
  const east = shoe("larch", climb, 10000, 12500, 625, 0);
  const extra = shoe("pine", climb, -12500, -10000, 1000, alternate ? 0 : 7, 500);
  const upper = shoe("cairn", landing, 17500, 20000, 625, 0);
  // The stored rims coincide at the PAGE CUT, not adjacent longitudinal
  // stops. Reserve the swept area between both hub centres rather than
  // presenting a zero-depth "protection" at that seam.
  const rims = [...mouth.retainedRim, ...mouth.exteriorRim].flatMap(([x, y, z]) =>
    [-pitch / 2, pitch / 2].map((d) => [x + d * mouth.out[0], y, z + d * mouth.out[1]] as Vec3),
  );
  const low = (k: number) => Math.floor(1000 * Math.min(...rims.map((p) => Number(p[k]))));
  const high = (k: number) => Math.ceil(1000 * Math.max(...rims.map((p) => Number(p[k]))));
  const traffic = {
    minMm: [low(0), low(1), low(2)] as Vec3,
    maxMm: [high(0), high(1) + 3000, high(2)] as Vec3,
  };
  const survey: GroundedDistrictSurvey = {
    admits: (n) =>
      n.frame === frame && n.stops.every((p) => p.atMm[1] - demand.thicknessMm > traffic.maxMm[1]),
    protectedSpace: [traffic],
    beds: () => [],
    candidates: (lane) =>
      lane.id === climb
        ? alternate
          ? [extra, east, west]
          : [west, east, extra]
        : lane.id === landing
          ? [upper]
          : [],
  };
  return { demand, survey, west, east, upper, extra };
}

type Selection = Extract<GroundedDistrictChoice, { kind: "Proposed" }>;
/** @param choice - Recovered stock read only. @returns Physical IDs in road order. */
function bearings(choice: Selection) {
  return choice.supports.flatMap(({ proof }) => proof.bearings.map(({ stock }) => stock));
}

/** @param source - Freshly recovered exterior and retained survey.
 * @param choice - Independently recovered road solution with real supports.
 * Both cooks use all contributors at once. Sweeps alone would miss absent
 * ground. Support rays alone would miss a mast punching through the road. */
async function inspect(source: Survey, choice: Selection) {
  const { at, frame, retained, land } = source;
  const grade = (x: number) => 6.25 + Math.min(x, 15) / 20;
  // The page owns both halves of its inlet, ending at the first old hub.
  // Distinguish the half-arm split at the survey cut from the handoff to
  // the original World. Infer that handoff from the measured street width.
  const [left, centre, right] = source.mouth.retainedRim;
  const ownerCut = (3 * pitch) / 4 - Math.hypot(left[0] - right[0], left[2] - right[2]) / 2;
  const stock = bearings(choice);
  for (const stream of ["geometry", "collision"] as const) {
    await withNativeContacts(
      {
        frame,
        covered: { min: [-240, -3, -240], max: [240, 14, 240] },
        profile: { radius: 0.2, height: 3, maxDistance: 48, endpointError: 1e-5 },
        bodies: [
          ...[retained, land, ...stock].map((b) => ({ owner: b.id, contact: b[stream] })),
          ...choice.value.network.links.map(({ id, mesh }) => ({
            owner: id,
            contact: mesh[stream],
          })),
        ],
      },
      ({ ray, sweep }) => {
        const floor = (owner: typeof frame, x: number, y: number, z: number) => {
          const hit = ray(at(x, y + 0.18, z), at(x, y - 0.18, z));
          if (
            hit.kind !== "Hit" ||
            hit.owner !== owner ||
            Math.abs(hit.position[1] - y) > 0.001 ||
            hit.normal[1] < 0.99
          )
            throw Error(JSON.stringify({ stream, owner, x, y, z, hit }));
        };
        for (const lateral of [-1, 0, 1]) {
          // Both shoulders and the axis, checking either side of each literal
          // seam instead of depending on the nearest hit at a shared vertex.
          for (let q = -59; q <= 89; q++)
            if (q !== 60) {
              const x = q / 4;
              floor(x < 15 ? climb : landing, x, grade(x), lateral);
            }
          for (const x of [14.98, 15.02]) floor(x < 15 ? climb : landing, x, grade(x), lateral);
          const top = (x: number) => at(x, grade(x) + 1.53, lateral);
          expect(sweep(top(-14.75), top(15)).kind).toBe("Clear");
          expect(sweep(top(15), top(22.25)).kind).toBe("Clear");
          expect(sweep(top(14.75), top(15.25)).kind).toBe("Clear");
          // Lower street spans the first signed hub, the two half-arms, and
          // its old survey owner. The visible street is 45 mm above the ground.
          for (const z of [
            -2.5,
            -1.25,
            -0.19,
            0,
            1.825,
            1.925,
            ownerCut - 0.02,
            ownerCut + 0.02,
            5.625,
            8.5,
            12,
          ])
            floor(z < ownerCut ? land.id : retained.id, lateral, centre[1], z);
          const a = at(lateral, 1.655, -2.5),
            b = at(lateral, 1.655, 12);
          expect(sweep(a, b).kind).toBe("Clear");
          expect(sweep(b, a).kind).toBe("Clear");
        }
        const under = ray(at(0, 3.25, 0), at(0, 6, 0));
        if (under.kind !== "Hit" || under.owner !== climb) throw Error(JSON.stringify(under));
        expect(under.position[1]).toBeCloseTo(5.75, 3);
        for (const [x, owner, h] of [
          [-11.25, id("birch"), 1],
          [11.25, id("larch"), 0.625],
          [18.75, id("cairn"), 0.625],
        ] as const) {
          // Probe the real soil 15 cm outside each shoe, then its own solid
          // column in mid-air. Full hidden contacts are the static proof's job.
          floor(land.id, x - 1.4, h, 0);
          floor(land.id, x + 1.4, h, 0);
          expect(ray(at(x, 2.5, -1.25), at(x, 2.5, 1.25))).toMatchObject({ kind: "Hit", owner });
        }
      },
    );
  }
}

it.each(samples)(
  "keeps a real signed road under its own measured graded crossing and fixed bearings, seed $seed",
  async (sample) => {
    const { journal, saved, cold } = await retain(sample);
    const source = await read(journal, sample);
    const { demand, survey } = elevated(source);
    const issued = proposeGroundedDistrictRoads(demand, survey);
    if (issued.kind !== "Proposed") throw Error(canonicalJson(issued));
    expect(issued.value.evidence.paths).toEqual([[climb, landing]]);
    expect(issued.beds).toEqual([]);
    expect(bearings(issued).map((b) => b.id)).toEqual([id("birch"), id("larch"), id("cairn")]);
    for (const { proof } of issued.supports)
      for (const { evidence } of proof.bearings)
        expect(evidence).toMatchObject({
          kind: "Verified",
          foundation: source.land.id,
          foundationKind: "soil",
          footprintMm2: 2500000,
        });
    const scope = { intent: await canonicalHash(demand), survey: source.survey };
    const captured = await captureRoadChoice(issued, scope);
    if (!captured) throw Error("Missing detached road receipt");
    const wire = canonicalJson(captured.record);
    const journal2 = cold(),
      again = await read(journal2, sample);
    expect(again.survey).toBe(scope.survey);
    expect(again.land.geometry.positions.buffer).not.toBe(source.land.geometry.positions.buffer);
    expect(again.land.collision.positions.buffer).not.toBe(source.land.collision.positions.buffer);
    const alternate = elevated(again, true);
    expect(alternate.demand).toEqual(demand);
    const fresh = proposeGroundedDistrictRoads(alternate.demand, alternate.survey);
    if (fresh.kind !== "Proposed") throw Error(canonicalJson(fresh));
    expect(bearings(fresh)[0]?.id).toBe(id("pine"));
    const restored = await recoverRoadChoice(
      wire,
      captured.digest,
      alternate.demand,
      { intent: await canonicalHash(alternate.demand), survey: again.survey },
      alternate.survey,
    );
    if (!restored) throw Error("Missing cold choice");
    expect(restored.value).toEqual(issued.value);
    expect(restored.supports).toEqual(issued.supports);
    await inspect(again, restored);

    // Keep the *name* but move the western support 500 mm across the grade.
    // It remains a valid geometric choice, just not the one already selected.
    const moved = {
      ...alternate.extra,
      request: { ...alternate.extra.request, id: alternate.west.request.id },
    };
    const changed: GroundedDistrictSurvey = {
      ...alternate.survey,
      candidates: (lane) => (lane.id === climb ? [moved, alternate.east] : [alternate.upper]),
    };
    const legal = proposeGroundedDistrictRoads(demand, changed);
    expect(legal.kind).toBe("Proposed");
    await expect(
      recoverRoadChoice(wire, captured.digest, demand, scope, changed),
    ).resolves.toBeUndefined();
    // Raise ONLY the old street in a real second World. Although every
    // elevated choice remains physically valid, the retained source differs.
    // It cannot reuse the prior receipt under that new survey authority.
    const raised = await retain(sample, 0, 0.375);
    const next = await read(raised.cold(), sample, 0.375);
    expect(next.survey).not.toBe(scope.survey);
    const elevatedAgain = elevated(next);
    const newChoice = proposeGroundedDistrictRoads(elevatedAgain.demand, elevatedAgain.survey);
    if (newChoice.kind !== "Proposed") throw Error(canonicalJson(newChoice));
    expect(newChoice.value).toEqual(issued.value);
    expect(newChoice.supports).toEqual(issued.supports);
    await expect(
      recoverRoadChoice(
        wire,
        captured.digest,
        demand,
        { ...scope, survey: next.survey },
        elevatedAgain.survey,
      ),
    ).resolves.toBeUndefined();
    expect(journal.captureRootCheckpoint()).toEqual(saved);
    expect(journal2.captureRootCheckpoint()).toEqual(saved);
  },
  30000,
);

it.each(samples)(
  "does not flatten a tilted pier bed at the original survey crossing, seed $seed",
  async (sample) => {
    const src = await read((await retain(sample)).journal, sample);
    const { demand, survey, west } = elevated(src);
    const approved = proposeGroundedDistrictRoads(demand, survey);
    if (approved.kind !== "Proposed") throw Error(canonicalJson(approved));
    expect(proposeGroundedDistrictRoads({ ...demand, gradePermille: 49 }, survey)).toMatchObject({
      kind: "Unknown",
      reason: "SearchExhausted",
    });
    const scope = { intent: await canonicalHash(demand), survey: src.survey };
    const captured = await captureRoadChoice(approved, scope);
    if (!captured) throw Error("Missing fixed choice");
    const deck = approved.value.network.links.find((l) => l.id === climb)?.mesh;
    const column = bearings(approved).find((b) => b.id === west.request.id);
    if (!deck || !column) throw Error("Missing contact owner");
    for (const tilt of [-0.125, 0.125]) {
      const altered = await retain(sample, tilt);
      const terrain = await read(altered.cold(), sample);
      expect(terrain.mouth).toEqual(src.mouth);
      expect(terrain.survey).not.toBe(src.survey);
      const moved = elevated(terrain);
      expect(moved.demand).toEqual(demand);
      expect(moved.west.request).toEqual(west.request);
      const sloping = moved.west.foundation;
      // Same 1 m at the centre. The 1:30 tilt displaces each end of the
      // actual 2.5 m cap footprint by 41.67 mm in opposite directions.
      const corners = new Set(
        [-1, 1].flatMap((i) =>
          [-1.875, 1.875].map((z) => terrain.at(-11.25 + i * 3.75, 1 + i * tilt, z).join(",")),
        ),
      );
      for (const stream of ["geometry", "collision"] as const) {
        const { indices, positions } = sloping[stream];
        const found = new Set<string>();
        for (const i of indices) found.add(positions.subarray(3 * i, 3 * i + 3).join(","));
        expect(found).toEqual(corners);
        // Only in this negative, isolate the discrepant stream so the earlier
        // visible refusal cannot mask a collision-only false acceptance.
        expect(
          verifyRoadBearing(west.request, column, {
            deck: { ...deck, id: climb },
            foundation: { ...west.foundation, [stream]: sloping[stream] },
            clearances: [],
          }),
        ).toMatchObject({ kind: "Rejected", reason: "Intrusion", stream });
      }
      expect(proposeGroundedDistrictRoads(demand, moved.survey)).toMatchObject({
        kind: "Unknown",
        reason: "SearchExhausted",
      });
      // Even a host providing the old scope value cannot bypass measurement
      // by presenting a physically changed source under the same page ID.
      await expect(
        recoverRoadChoice(
          canonicalJson(captured.record),
          captured.digest,
          demand,
          scope,
          moved.survey,
        ),
      ).resolves.toBeUndefined();
      expect(altered.journal.captureRootCheckpoint()).toEqual(altered.saved);
    }
  },
  25000,
);
