import { expect, it } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import type { RoadNetworkDemand } from "@scenurgy/generation/routes/road-network";
import {
  verifyDistrictTerminals,
  type RetainedRoadTerminal,
} from "@scenurgy/settlement-pack/transport/terminal-joins";

const id = (s: string) => parseDurableId("interlock:" + s, "");
const epoch = "fixed owner snapshot";
function witness(turn: boolean) {
  const frame = id("survey"),
    a = id("tie-left"),
    b = id("tie-right"),
    lane = id("new-corridor");
  const at = (x: number, y: number, z = 0): Vec3 =>
    turn ? [-z - 14250, y, x - 18375] : [x - 41500, y, z + 17375];
  const left = { id: a, atMm: at(0, 1250) },
    right = { id: b, atMm: at(25000, 2500) };
  const stock = (fromMm: Vec3, toMm: Vec3, widthMm: number) =>
    buildPlanarRoadDeck({
      frame,
      fromMm,
      toMm,
      widthMm,
      thicknessMm: 500,
    });
  const network: RoadNetworkDemand = {
    frame,
    stops: [left, right],
    links: [
      {
        id: lane,
        from: a,
        to: b,
        mode: "ramp",
        traffic: "both",
        mesh: stock(left.atMm, right.atMm, 2500),
      },
    ],
    required: [{ from: a, to: b }],
    widthMm: 2500,
    gradePermille: 50,
    headroomMm: 3500,
  };
  const leftAnchor = { id: id("before"), atMm: at(-12000, 1250) },
    rightAnchor = { id: id("after"), atMm: at(38000, 2500) };
  const before: RetainedRoadTerminal = {
    id: id("supply"),
    owner: id("old-west"),
    source: "a".repeat(64),
    snapshot: epoch,
    stop: left,
    anchor: leftAnchor,
    edge: id("left-stub"),
    mode: "level",
    access: "both",
    mesh: stock(leftAnchor.atMm, left.atMm, 3500),
  };
  const after: RetainedRoadTerminal = {
    id: id("outlet"),
    owner: id("old-east"),
    source: "b".repeat(64),
    snapshot: epoch,
    stop: right,
    anchor: rightAnchor,
    edge: id("right-stub"),
    mode: "level",
    access: "exit",
    mesh: stock(right.atMm, rightAnchor.atMm, 2750),
  };
  return { network, before, after, forward: { from: before.id, to: after.id }, lane, stock };
}

it.each([false, true])(
  "joins actual unequal retained roads through an exact grade, turn=%s",
  (turn) => {
    const { network, before, after, forward, lane } = witness(turn);
    const result = verifyDistrictTerminals(network, epoch, [after, before], [forward]);
    expect(result).toEqual({
      kind: "Verified",
      trips: [
        {
          ...forward,
          links: [before.edge, lane, after.edge],
          fromOwner: before.owner,
          toOwner: after.owner,
          fromSource: before.source,
          toSource: after.source,
        },
      ],
    });
    expect(
      verifyDistrictTerminals(network, epoch, [before, after], [{ from: after.id, to: before.id }]),
    ).toEqual({ kind: "Rejected", reason: "Direction" });
  },
);

it("rejects a shifted or foreign mouth although road identities and access flags are unchanged", () => {
  const { network, before, after, forward } = witness(true);
  const y: Vec3 = [after.stop.atMm[0], after.stop.atMm[1] + 125, after.stop.atMm[2]];
  expect(
    verifyDistrictTerminals(
      network,
      epoch,
      [before, { ...after, stop: { ...after.stop, atMm: y } }],
      [forward],
    ),
  ).toEqual({ kind: "Rejected", reason: "Terminal" });
  expect(
    verifyDistrictTerminals(
      network,
      epoch,
      [before, { ...after, snapshot: "prior authorization" }],
      [forward],
    ),
  ).toEqual({ kind: "Rejected", reason: "Scope" });
});

it("cannot use a render-only shoulder or silently supersede another required movement", () => {
  const { network, before, after, forward, stock } = witness(false);
  const skinny = stock(after.stop.atMm, after.anchor.atMm, 2250).collision;
  expect(
    verifyDistrictTerminals(
      network,
      epoch,
      [before, { ...after, mesh: { ...after.mesh, collision: skinny } }],
      [forward],
    ),
  ).toMatchObject({ kind: "Rejected", reason: "Measured" });
  const originalReverse = { from: after.stop.id, to: before.stop.id };
  expect(
    verifyDistrictTerminals(
      {
        ...network,
        links: network.links.map((link) => ({ ...link, traffic: "forward" })),
        required: [...network.required, originalReverse],
      },
      epoch,
      [before, { ...after, access: "both" }],
      [forward],
    ),
  ).toMatchObject({
    kind: "Rejected",
    reason: "Measured",
    evidence: { kind: "Rejected", reason: "Disconnected" },
  });
});
