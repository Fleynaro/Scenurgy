import { canonicalJson, type Vec3 } from "@scenurgy/contracts";
import type { RoadBearingRequest } from "@scenurgy/settlement-pack/transport/bearing";
import { extractBearingSource } from "@scenurgy/settlement-pack/transport/bearing-source";
import type {
  GroundedDistrictRequest,
  GroundedDistrictSurvey,
} from "@scenurgy/settlement-pack/transport/grounded-district";
import { id, pitch, type Survey } from "./frontier-road-source";

export const climb = id("terrace"),
  landing = id("turnout");

/** @param source - Measured lower street and solid exterior land.
 * @param alternate - Reverse supplier order and cost preference after recovery.
 * @param rampMidMm - Authorized ramp surface elevation at the street crossing.
 * @returns A detached local road proposal. The street below is a protected
 * through-route, NOT a synthetic new lane or a turn onto this incline. */
export function elevated(source: Survey, alternate = false, rampMidMm = 6250) {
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
    stations: [
      station(start, -15000, rampMidMm - 750),
      station(stop, 15000, rampMidMm + 750),
      station(end, 22500, rampMidMm + 750),
    ],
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
    const top = (x: number) =>
      mm(x, rampMidMm - demand.thicknessMm + (lane === climb ? x / 20 : 750), side);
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
