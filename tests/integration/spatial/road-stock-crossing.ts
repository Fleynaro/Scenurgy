import { canonicalHash, canonicalJson, parseDurableId, type Vec3 } from "@scenurgy/contracts";
import type { BearingCandidate } from "@scenurgy/settlement-pack/transport/bearing-chain";
import {
  proposeGroundedDistrictRoads,
  type GroundedDistrictRequest,
  type GroundedDistrictSurvey,
} from "@scenurgy/settlement-pack/transport/grounded-district";
import { captureRoadChoice } from "@scenurgy/settlement-pack/transport/road-choice";

export const member = (name: string) => parseDurableId("delta:" + name, "");
const frame = member("survey");
const climb = member("rise"),
  canal = member("cut"),
  square = member("plaza");
const start = member("west"),
  inPort = member("incoming"),
  outPort = member("outgoing"),
  end = member("south");
const first = member("low-a"),
  last = member("low-b");

/** @param turned - Change the world origin in all axes, rotate the entire profile.
 * @param alias - Give a structural column the identity of a different lane.
 * @returns Actual v1 stock chosen by physical admission, not arbitrary mesh fixtures.
 * The lower through-road crosses under the middle of a 1:16 grade. A distinct
 * bearing supports the upper turn. Stops, deck undersides and ground use mm. */
export async function crossing(turned: boolean, alias = false) {
  const mm = (x: number, y: number, z: number): Vec3 =>
    turned ? [13625 - z, y - 1125, 19250 + x] : [x - 18250, y + 625, z + 2625];
  const metres = (x: number, y: number, z: number): Vec3 => {
    const [a, b, c] = mm(1000 * x, 1000 * y, 1000 * z);
    return [a / 1000, b / 1000, c / 1000];
  };
  const point = (id: typeof start, x: number, y: number, z: number) => ({
    id,
    candidates: [{ atMm: mm(x, y, z), cost: 0 }],
  });
  const request: GroundedDistrictRequest = {
    frame,
    widthMm: 3000,
    thicknessMm: 500,
    headroomMm: 3000,
    gradePermille: 63,
    topologyLimit: 2,
    placementLimit: 12,
    stations: [
      point(start, -24000, 5000, 0),
      point(end, 0, 6250, 13000),
      point(first, -14000, 0, -11000),
      point(last, -14000, 0, 11000),
    ],
    junctions: [
      {
        ...point(square, 0, 6250, 0),
        sideMm: 8000,
        ports: [
          { id: inPort, edge: turned ? "north" : "west", traffic: "in" },
          { id: outPort, edge: turned ? "west" : "south", traffic: "out" },
        ],
        movements: [{ from: inPort, to: outPort }],
      },
    ],
    junctionGrounding: [
      { junction: square, minCount: 1, maxGapMm: 3000, axis: turned ? "z" : "x" },
    ],
    required: [
      { from: start, to: end },
      { from: first, to: last },
    ],
    corridors: [
      {
        lane: { id: climb, from: start, to: inPort, traffic: "forward", mode: "ramp" },
        grounding: { minCount: 2, maxGapMm: 12000 },
        required: true,
        cost: 0,
      },
      {
        lane: { id: member("return"), from: outPort, to: end, traffic: "both", mode: "level" },
        required: true,
        cost: 0,
      },
      {
        lane: { id: canal, from: first, to: last, traffic: "both", mode: "level" },
        required: true,
        cost: 0,
      },
    ],
  };
  const slab = (name: string, l: number, r: number, b: number, t: number, h: number) => {
    const corners = Float32Array.from(
      [mm(l, h, b), mm(l, h, t), mm(r, h, t), mm(r, h, b)].flat(),
      (v) => v / 1000,
    );
    return {
      frame,
      id: member(name),
      kind: "foundation" as const,
      geometry: { positions: corners, indices: Uint16Array.of(0, 1, 2, 0, 2, 3) },
      collision: { positions: corners.slice(), indices: Uint16Array.of(0, 1, 3, 1, 2, 3) },
    };
  };
  const footing = (
    name: string,
    deckId: typeof square,
    x: number,
    y: number,
    base: number,
  ): BearingCandidate => {
    const foundation = slab(name + ".bed", x, x + 2000, -1000, 1000, base);
    return {
      cost: 0,
      foundation,
      request: {
        frame,
        id: member(name),
        deckId,
        foundationId: foundation.id,
        groundMm: mm(x, base, 0)[1],
        kind: deckId === square ? "abutment" : "column",
        widthMm: 2000,
        fromMm: mm(x, y, 0),
        toMm: mm(x + 2000, y + (deckId === square ? 0 : 125), 0),
      },
    };
  };
  const bearings = [
    footing(alias ? "cut" : "stem", climb, -22000, 4625, 250),
    footing("spur", climb, -8000, 5500, -250),
    footing("abutment", square, -1000, 5750, 125),
  ];
  const lower = slab("drain", -15500, -12500, -11000, 11000, -500);
  const upper = slab("ledge", -1500, 1500, 4000, 13000, 5750);
  const survey: GroundedDistrictSurvey = {
    admits: (n) => n.frame === frame,
    beds: (lane) => [lane.id === canal ? lower : upper],
    candidates: () => bearings.filter((b) => b.request.deckId === climb),
    junctionCandidates: () => bearings.filter((b) => b.request.deckId === square),
  };
  const scope = {
    intent: await canonicalHash(request),
    survey: await canonicalHash([frame, ...bearings.map((b) => b.request), lower.id, upper.id]),
  };
  const choice = proposeGroundedDistrictRoads(request, survey);
  if (choice.kind !== "Proposed") throw Error(canonicalJson(choice));
  const receipt = await captureRoadChoice(choice, scope);
  if (!receipt) throw Error("Unrecordable stock");
  return { choice, request, survey, scope, receipt, frame, metres };
}
