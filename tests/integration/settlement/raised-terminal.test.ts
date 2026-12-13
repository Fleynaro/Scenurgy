import { assert, expect, it } from "vitest";
import { parseDurableId, type Vec3 } from "@scenurgy/contracts";
import { verifyWalkJoint, type WalkMouth } from "@scenurgy/generation/routes/joint";
import {
  baseFinish,
  buildModule,
  matchPassageEndpoint,
  type LevelIntent,
  type Run,
  type Socket,
} from "@scenurgy/levels-pack";
import {
  planRaisedTerminal,
  residentFlight,
  type RaisedTerminal,
} from "@scenurgy/levels-pack/site-stock";
import { withNativeContacts } from "../physics/native-contact-chamber";
import { bodies, passageWindow, type Module } from "./raised-window";
const finish = {
  ...baseFinish,
  bay: 2,
  deckJoints: 0,
  stripes: 0,
  guidance: 0,
  edgeTrim: 0,
  ribs: 0,
  portalLight: 0,
  panels: 0,
  windows: 0,
  lamps: 0,
  overhead: 0,
  pipes: 0,
  rings: 0,
  trim: 0.125,
};

const signal = new AbortController().signal;
const frame = parseDurableId("test:upperFrame", "");
const walker = { widthMm: 700, heightMm: 1800, reachMm: 500 };
const axial = {
  room: "gallery",
  via: "span",
  axis: "x",
  direction: 1,
  width: 3,
  height: 3,
} as const;
const elbow = {
  room: "attic",
  via: "access",
  axis: "z",
  direction: -1,
  width: 2.5,
  height: 2.75,
} as const;
// Specify one terminal, not a closed list of module placements. The
// solver works *backwards* from this independently authored deck. No
// correction of stair rise, angles or final triangle coordinates.
function request(
  gate: RaisedTerminal,
  at: Vec3 = [0, 4, 0],
  // Keep the horizontal going independently representable, too. In
  // particular 10/31 m does not survive a native position query exactly;
  // this witness uses two finite design pitches, not a looser tolerance.
  run = residentFlight.count * (gate.axis === "x" ? 5 / 16 : 6 / 16),
  rise = residentFlight.rise,
): LevelIntent {
  const branch = gate.axis === "z";
  return {
    finish,
    decks: 2,
    width: 3,
    height: 3,
    profile: "square",
    rooms: [
      { id: "foyer", shape: "box", width: 8, depth: 8, height: 4 },
      { id: gate.room, at, shape: "box", width: branch ? 9 : 8, depth: branch ? 10 : 8, height: 4 },
      ...(branch ? [{ id: "annex", shape: "round" as const, width: 6, depth: 6, height: 4 }] : []),
    ],
    links: [
      { id: "ascent", from: "foyer", to: gate.room, bearing: 0, stairs: true, rise, run },
      ...(branch ? [{ id: "cross", from: "foyer", to: "annex", bearing: 90, run: 6 }] : []),
    ],
  };
}

// Independent receiver data. It is neither built by the landing
// provider nor assigned an origin by copying the opened room's port.
function bridge(gate: RaisedTerminal, at: Vec3): Run {
  const { axis, direction, width, height } = gate;
  const yaw = axis === "x" ? 0 : -Math.PI / 2;
  const a: Socket = { via: gate.via, yaw, at, width, height, profile: "square" };
  const end: Vec3 =
    axis === "x" ? [at[0] + 8 * direction, at[1], at[2]] : [at[0], at[1], at[2] + 8 * direction];
  return {
    id: gate.via,
    from: gate.room,
    to: "ridge",
    a,
    b: { ...a, at: end, yaw: yaw + Math.PI },
    length: 8,
    turn: 0,
    steps: 0,
    finish,
    door: "none",
    open: true,
  };
}

/** Only installed SDK mouths nominate poses. Never read the expected X/Y/Z
 * from the test row here, or use a part name to exclude obstructions. */
function mouth(module: Module, id: string, width: number): WalkMouth {
  const port = module.construction.attachments.find((p) => p.id === id);
  assert(port && port.required && port.contract === "levels:Passage" && port.version === 1);
  const {
    position: [x, y, z],
    rotation: [i, j, k, w],
  } = port.pose;
  assert(i === 0 && k === 0 && Math.abs(j * j + w * w - 1) < 1e-12);
  const dx = w * w - j * j,
    dz = -2 * j * w;
  const axis = Math.abs(dx) > Math.abs(dz) ? "x" : "z";
  assert(Math.abs(axis === "x" ? dz : dx) < 1e-12);
  const along = walker.reachMm / 1000,
    across = walker.widthMm / 2000;
  const a = axis === "x" ? along : across,
    b = axis === "x" ? across : along;
  const lo: Vec3 = [x - a, y, z - b],
    hi: Vec3 = [x + a, y + walker.heightMm / 1000, z + b];
  const source = bodies(module);
  return {
    frame,
    at: [x * 1000, y * 1000, z * 1000],
    widthMm: width * 1000,
    axis,
    direction: (axis === "x" ? dx : dz) > 0 ? 1 : -1,
    geometry: passageWindow(source.geometry, lo, hi),
    collision: passageWindow(source.collision, lo, hi),
  };
}

// Use the full, unfiltered native meshes for a second check: two rays
// per step distinguish a tread from a coincident sloping support.
async function native(
  flight: Run,
  gate: RaisedTerminal,
  [x, y, z]: Vec3,
  parts: readonly Module[],
) {
  const stair = parseDurableId("test:flight", "");
  await withNativeContacts(
    {
      frame,
      bodies: parts.map((m, n) => ({
        owner: n === 0 ? stair : parseDurableId("test:part" + String(n), ""),
        contact: bodies(m).collision,
      })),
      covered: { min: [-34, -2, -25], max: [34, 14, 28] },
      profile: { radius: 0.35, height: 1.8, maxDistance: 32, endpointError: 1e-5 },
    },
    (q) => {
      const [start, below, centre] = flight.a.at;
      for (let i = 0; i < 31; i++)
        for (const delta of [0.25, 0.75]) {
          const px = start + ((i + delta) * flight.length) / 31,
            py = below + i * (53 / 512);
          const hit = q.ray([px, py + 0.15, centre], [px, py - 0.15, centre]);
          assert(hit.kind === "Hit" && hit.owner === stair && hit.normal[1] > 0.99);
          expect(hit.position[1]).toBeCloseTo(py, 5);
        }
      for (let i = 1; i <= 31; i++) {
        const px = start + (i * flight.length) / 31,
          py = below + (i - 0.5) * (53 / 512);
        const wall = q.ray([px - 0.035, py, centre], [px + 0.035, py, centre]);
        assert(wall.kind === "Hit" && wall.owner === stair && Math.abs(wall.normal[0]) > 0.99);
        expect(wall.position[0]).toBeCloseTo(px, 5);
      }
      const stride = (n: number): Vec3 =>
        gate.axis === "x" ? [x + n, y + 0.91, z] : [x, y + 0.91, z - n];
      expect(q.sweep(stride(-1), stride(6)).kind).toBe("Clear");
      expect(q.sweep(stride(6), stride(-1)).kind).toBe("Clear");
      for (const d of [-0.02, 0.02, 5]) {
        const [u, , v] = stride(d);
        const hit = q.ray([u, y + 0.25, v], [u, y - 0.25, v]);
        assert(hit.kind === "Hit" && hit.normal[1] > 0.99);
        expect(hit.owner).toBe(d < 0 ? "test:part1" : "test:part2");
        expect(hit.position[1]).toBeCloseTo(y, 5);
      }
    },
  );
}
const examples = [
  { gate: axial, centre: [0, 4, 0], end: [4, 4, 0], seed: 38041 },
  { gate: elbow, centre: [6.25, 4.5, -2.125], end: [6.25, 4.5, -7.125], seed: 99487 },
] as const;
it.each(examples)(
  "checks an optional native $gate.axis mouth at both tiers",
  async ({ gate, centre, end, seed }) => {
    const { sealed, opened, socket } = planRaisedTerminal(request(gate, centre), gate, seed);
    const stair = sealed.links.find((r) => r.id === "ascent");
    const original = sealed.rooms.find((r) => r.id === gate.room);
    assert(stair && original);
    expect(original.ports).toHaveLength(1);
    expect(stair.steps).toBe(31);
    expect(stair.b.at[1] - stair.a.at[1]).toBe((31 * 53) / 512);
    expect(opened.ports).toEqual([...original.ports, socket]);
    expect(opened.outline).toEqual(original.outline);
    expect(socket.at).toEqual(end);
    expect(socket.via).toBe(gate.via);
    const other = bridge(gate, end);
    expect(matchPassageEndpoint(socket, other)).toBe(0);
    const key = "cell." + gate.room + ".port." + gate.via;
    for (const lod of [0, 2] as const) {
      const [lower, landing, sweep, closed] = await Promise.all([
        buildModule(stair, seed, lod),
        buildModule(opened, seed, lod),
        buildModule(other, seed + 1, lod),
        buildModule(original, seed, lod),
      ]);
      expect(closed.construction.attachments.some((p) => p.id === key)).toBe(false);
      expect(landing.recipe.digest).not.toBe(closed.recipe.digest);
      const a = mouth(landing, key, gate.width),
        b = mouth(sweep, "link." + gate.via + ".port.0", other.a.width);
      expect(verifyWalkJoint(a, b, walker, signal)).toEqual({ kind: "Verified" });
      const displaced = { ...b, at: [b.at[0], b.at[1] + 0.5, b.at[2]] as const };
      expect(verifyWalkJoint(a, displaced, walker).kind).toBe("Rejected");
      // The registered dead end has the same fan. Giving its actual sealed wall
      // the name of our new opening cannot authorize either stream.
      const barrier = bodies(closed);
      for (const stream of ["geometry", "collision"] as const) {
        // Metadata still agrees. The measured stream itself has moved by
        // a quarter-mm, less than a route tick: it must not be rounded back.
        const positions = b[stream].positions.map((v, i) => (i % 3 === 1 ? v + 0.00025 : v));
        const shifted = { ...b, [stream]: { ...b[stream], positions } };
        expect(verifyWalkJoint(a, shifted, walker)).toMatchObject({
          kind: "Rejected",
          reason: "InvalidMesh",
          side: "destination",
          stream,
        });
        const [x, y, z] = end;
        const closedWindow = passageWindow(
          barrier[stream],
          [x - 0.5, y, z - 0.5],
          [x + 0.5, y + 1.8, z + 0.5],
        );
        expect(verifyWalkJoint({ ...a, [stream]: closedWindow }, b, walker)).toMatchObject({
          kind: "Rejected",
          stream,
        });
      }
      await native(stair, gate, end, [lower, landing, sweep]);
    }
  },
  15000,
);
it("refuses off-grid landing geometry, occupied or stale identities, missing run and changed rise", () => {
  for (const at of [
    [0, 4.258984088897705, 0],
    [0, 4.001, 0],
    [0.01, 4, 0],
  ] as const)
    expect(() => planRaisedTerminal(request(axial, at), axial)).toThrow(/grid/);
  for (const gate of [
    { ...axial, via: "ascent" },
    { ...axial, direction: -1 },
    { ...axial, width: 8 },
    { ...axial, room: "foyer" },
  ] as const)
    expect(() => planRaisedTerminal(request(axial), gate)).toThrow();
  expect(() => planRaisedTerminal(request(axial, undefined, 8), axial)).toThrow(/flight/);
  expect(() => planRaisedTerminal(request(axial, undefined, 10, 3.2), axial)).toThrow(/flight/);
});
