import { expect, it } from "vitest";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { applyPose } from "@scenurgy/asset-sdk";
import { parseDurableId, type DurableId, type Vec3 } from "@scenurgy/contracts";
import {
  buildTempleAssembly,
  type TempleDoor,
  type TempleModule,
} from "@scenurgy/star-wars-pack/levels/jedi-temple/assembly";
import { createGroundedTraversal, type StairFlight } from "../../../apps/client/physics/traversal";
import {
  withNativeContacts,
  type ChamberBody,
  type ContactQueries,
} from "../physics/native-contact-chamber";
type Temple = Awaited<ReturnType<typeof buildTempleAssembly>>;
const frame = parseDurableId("walk:temple", "");
// The Havok triangle mesh cook returned 0.1796875 m for a nominal 18 cm
// tread. Budget half a millimetre per endpoint for the native lattice;
// the engine still charges this error to the swept radius. No engine
// thresholds or registrations are changed by this fixture.
const actor = {
  height: 1.8,
  radius: 0.35,
  stepMetres: 0.13,
  maxGrade: 0.5,
  skinMetres: 0.02,
  groundSearchMetres: 0.3,
  endpointError: 0.0005,
};
const owner = (id: string) => parseDurableId("walk:" + id, "");
function body(owner: DurableId, positions: Float32Array): ChamberBody {
  return {
    owner,
    contact: {
      positions,
      indices: Uint32Array.from({ length: positions.length / 3 }, (_, i) => i),
    },
  };
}
/** The resident controller demands different bodies for a flight and its
 * landing. Assign real horizontal faces per reach, keep every other face
 * with its module, and install ALL of them together. No proxy stairs,
 * clipping, reorientation or offsets to accommodate a player. */
function pieces(lower: DurableId, mesh: Float32Array, flights: readonly StairFlight[]) {
  if (!flights.length) return [body(lower, mesh)];
  const parts = new Map<DurableId, number[]>();
  for (let i = 0; i < mesh.length; i += 9) {
    const face = mesh.subarray(i, i + 9),
      y = face[1] ?? NaN;
    const target =
      y === face[4] && y === face[7]
        ? flights.find((f) => {
            const k = f.axis === "x" ? 0 : 2;
            const centre = ((face[k] ?? NaN) + (face[k + 3] ?? NaN) + (face[k + 6] ?? NaN)) / 3;
            const d = f.direction * (centre - f.first[k]);
            return (
              d > 0 &&
              d < f.going * f.count &&
              y > f.first[1] + 0.01 &&
              y <= f.first[1] + f.rise * f.count + 0.01
            );
          })
        : undefined;
    const id = target?.stair ?? lower;
    let a = parts.get(id);
    if (!a) {
      a = [];
      parts.set(id, a);
    }
    a.push(...face);
  }
  return [...parts].map(([id, data]) => body(id, new Float32Array(data)));
}
/** Flight stations nominate hypotheses for the controller. Each tread
 * must still pass its bidirectional Havok rehearsal, centre and flanks.
 * The two rooms without corridor metadata use their independent public
 * dimensions: a 4 m run after a 1 m apron in the sunken theatre, and
 * 15 treads over 5.15 m ending at a 3.05 m terrace in Skylight Hall. */
function stairRuns(m: TempleModule): StairFlight[] {
  const lower = owner(m.id);
  const s = m.stair;
  if (s) {
    const next = applyPose([0, 0, 1], m.pose),
      axis = Math.abs(next[0] - m.pose.position[0]) > 0.5 ? "x" : "z";
    const k = axis === "x" ? 0 : 2;
    return s.bays
      .filter((b) => b.steps)
      .map((b) => ({
        frame,
        lower,
        stair: owner(m.id + "." + b.id),
        first: applyPose([0, b.y, b.end], m.pose),
        axis,
        direction: next[k] > m.pose.position[k] ? 1 : -1,
        count: b.steps,
        rise: s.c.riser,
        going: s.c.tread,
        width: s.c.width,
      }));
  }
  if (m.id === "briefing") {
    const entrance = m.sockets[0];
    if (!entrance) throw Error("Missing theatre entrance");
    return [
      {
        frame,
        lower,
        stair: owner("briefing.stage"),
        first: [entrance.at[0] + 5, entrance.at[1] - 1.95, entrance.at[2]],
        axis: "x",
        direction: -1,
        rise: 1.95 / 12,
        going: 4 / 12,
        count: 12,
        width: 2,
      },
    ];
  }
  if (m.id === "skylight") {
    const a = m.sockets.find((k) => k.via === "front-low"),
      b = m.sockets.find((k) => k.via === "back-high");
    if (!a || !b) throw Error("Missing Skylight axis");
    return [
      {
        frame,
        lower,
        stair: owner("skylight.stage"),
        first: [b.at[0], a.at[1], b.at[2] + 8.2],
        axis: "z",
        direction: -1,
        rise: (b.at[1] - a.at[1]) / 15,
        going: 5.15 / 15,
        count: 15,
        width: 2,
      },
    ];
  }
  return [];
}
function fixture(t: Temple) {
  const flights = new Map(t.modules.map((m) => [m.id, stairRuns(m)]));
  const bodies = t.occurrences.flatMap((o) =>
    pieces(
      owner(o.id),
      t.contact.subarray(o.firstContact, o.firstContact + o.contactLength),
      flights.get(o.id) ?? [],
    ),
  );
  expect(bodies.reduce((n, b) => n + b.contact.positions.length, 0)).toBe(t.contact.length);
  const chamber = {
    frame,
    bodies,
    covered: { min: [-250, -10, -250], max: [250, 90, 250] } as const,
    profile: { ...actor, maxDistance: 3 },
  };
  return { flights, chamber };
}
const axis = (d: TempleDoor) => (Math.abs(Math.cos(d.socket.yaw)) > 0.5 ? 0 : 2);
function inward({ socket: s }: TempleDoor, r = 0.75): Vec3 {
  return [s.at[0] - r * Math.cos(s.yaw), s.at[1], s.at[2] - r * Math.sin(s.yaw)];
}
const stand = actor.height / 2 + actor.skinMetres;
function support(q: ContactQueries, [x, y, z]: Vec3, id: DurableId) {
  const r = q.ray([x, y + 0.1, z], [x, y - 0.1, z]);
  if (
    r.kind !== "Hit" ||
    r.owner !== id ||
    Math.abs(r.position[1] - y) > 0.001 ||
    r.normal[1] < 0.999
  )
    throw Error(JSON.stringify({ r, id, x, y, z }));
  return r.normal;
}
/** The walker can step over a very narrow gap. Check the support of both
 * jambs 2 cm inside each partner as well. Independently intersect the
 * indexed, intact drawing on its own side: an invisible bridge is not a
 * floor, nor does a physical passage excuse a visible panel across it. */
function inspect(t: Temple, q: ContactQueries, d: TempleDoor) {
  const { socket: s } = d;
  const [x, y, z] = inward(d, 0.02);
  for (const side of [0, actor.radius, -actor.radius])
    support(q, [x - side * Math.sin(s.yaw), y, z + side * Math.cos(s.yaw)], owner(d.id));
  const occurrence = t.occurrences.find((o) => o.id === d.id);
  if (!occurrence) throw Error("No active threshold owner");
  const floor = new Ray(new Vector3(x, y + 0.1, z), new Vector3(0, -1, 0), 0.2);
  const eye = new Ray(
    new Vector3(x, y + 1.57, z),
    new Vector3(Math.cos(s.yaw), 0, Math.sin(s.yaw)),
    0.04,
  );
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  let surface = "";
  for (const draw of t.complete.slice(
    occurrence.firstDraw,
    occurrence.firstDraw + occurrence.draws,
  )) {
    const { positions: p, indices: i } = draw;
    for (let k = 0; k < i.length; k += 3) {
      Vector3.FromArrayToRef(p, (i[k] ?? NaN) * 3, a);
      Vector3.FromArrayToRef(p, (i[k + 1] ?? NaN) * 3, b);
      Vector3.FromArrayToRef(p, (i[k + 2] ?? NaN) * 3, c);
      const hit = floor.intersectsTriangle(a, b, c);
      if (hit && Math.abs(hit.distance - 0.1) < 0.01)
        surface =
          draw.surfaces?.find((r) => r.firstIndex <= k && k < r.firstIndex + r.indexCount)?.part ??
          "";
      const blocked = eye.intersectsTriangle(a, b, c);
      if (blocked && blocked.distance >= 0 && blocked.distance < eye.length)
        throw Error("Optical cap at " + d.id + "/" + s.via);
    }
  }
  expect(surface, d.id + "/" + s.via).toMatch(new RegExp("^" + d.id + "\\."));
}
async function exercise(
  t: Temple,
  { flights, chamber }: ReturnType<typeof fixture>,
  upper = false,
) {
  return withNativeContacts(chamber, (q, { scene, domain }) => {
    let tick = 0,
      rises = 0,
      drops = 0,
      leases = 0;
    const current = () => ({ ...domain, tick });
    let w = createGroundedTraversal(scene, current, actor);
    function pose() {
      const p = w.snapshot();
      if (!p) throw Error("Lost current pose");
      return p;
    }
    function go(k: 0 | 2, target: number) {
      for (let i = 0; i < 800; i++) {
        const p = pose(),
          d = target - p.centre[k];
        if (Math.abs(d) < 0.0001) return;
        ++tick;
        const u = Math.max(-1, Math.min(1, d / actor.stepMetres));
        const r = w.step(current(), k === 0 ? [u, 0] : [0, u]);
        if (r.kind === "Idle") continue;
        if (r.kind !== "Moved")
          throw Error(JSON.stringify({ p, r, target, k, tick }), { cause: r });
        const dy = r.pose.centre[1] - p.centre[1];
        if (dy > 0.01) rises++;
        if (dy < -0.01) drops++;
      }
      throw Error("No progress");
    }
    // One live scene and one reset, but never >1 registered flight at a
    // time. The 8-flight / 64-riser production limits remain untouched.
    // Re-admit the previous exact stance on the landing, not a waypoint.
    function adopt(f: StairFlight) {
      const before = pose();
      const footing = () => {
        const {
          centre: [x, y, z],
          support: id,
        } = pose();
        return support(q, [x, y - stand, z], id);
      };
      const normal = footing();
      w.dispose();
      w = createGroundedTraversal(scene, current, actor, undefined, [f]);
      leases++;
      const moved = w.adopt(current(), before);
      if (moved.kind !== "Placed")
        throw Error(JSON.stringify({ moved, f, before }), { cause: moved });
      expect(moved.pose).toEqual({ ...before, tick });
      expect(footing()).toEqual(normal);
    }
    function walk(a: TempleDoor, b: TempleDoor) {
      const k = axis(a),
        v = axis(b),
        goal = inward(b);
      const runs = flights.get(a.id) ?? [];
      if (a.id === b.id && Math.abs(a.socket.at[1] - b.socket.at[1]) > 0.01) {
        const up = a.socket.at[1] < b.socket.at[1];
        for (const f of up ? runs : [...runs].reverse()) {
          adopt(f);
          go(k, f.first[k] + f.direction * (up ? f.going * f.count + 1 : -1));
        }
      }
      go(k, goal[k]);
      if (k !== v) go(v, goal[v]);
      const p = pose();
      if (
        p.support !== owner(b.id) ||
        Math.hypot(goal[0] - p.centre[0], goal[1] + stand - p.centre[1], goal[2] - p.centre[2]) >
          0.002
      )
        throw Error(JSON.stringify({ p, b, goal }));
    }
    const seen = new Set<(typeof t.joins)[number]>();
    function visit(a: TempleDoor) {
      // The shared Processional Hall and Archives each contain two decks
      // with the SAME occurrence ID. Reach each from its own door unless
      // a real flight connects its levels. Never infer vertical connectivity.

      const deck = (d: TempleDoor) =>
        d.id === a.id &&
        (flights.get(a.id)?.length || Math.abs(d.socket.at[1] - a.socket.at[1]) < 0.001);
      const exits = t.joins.filter((j) => !seen.has(j) && (deck(j.a) || deck(j.b)));
      if (!exits.length) {
        const k = axis(a),
          f = flights.get(a.id)?.[0];
        if (f) adopt(f);
        const metres = new Map([
          ["council", 5],
          ["stack", 10],
          ["hangar", 10],
          ["briefing", 6],
        ]);
        if (t.transfer && a.id === t.transfer.id) {
          const stop = t.transfer.stops.find((s) => s.id === a.socket.via);
          if (!stop) throw Error("Unknown Council station");
          // Start from the real landing, cross the 18 cm sill and stop
          // at the cabin centre. The opposite landing must stop the
          // same grounded controller at a solid door, not a floor gap.
          const centre = inward(a, Math.abs(stop.mouth.at[2]))[k];
          if (stop.closed) {
            let hit: unknown;
            try {
              go(k, centre);
            } catch (e) {
              hit = e;
            }
            expect(hit).toMatchObject({
              cause: { kind: "Blocked", reason: "obstacle", owner: owner(a.id) },
            });
            expect(Math.abs(pose().centre[k] - centre)).toBeGreaterThan(2);
          } else {
            go(k, centre);
            expect(pose().centre[k]).toBeCloseTo(centre);
            expect(pose().centre[1]).toBeCloseTo(a.socket.at[1] + stand);
          }
        } else go(k, inward(a, metres.get(a.id) ?? 1.5)[k]);
        expect(pose().support).toBe(owner(a.id));
        go(k, inward(a)[k]);
      }
      for (const j of exits) {
        seen.add(j);
        const [b, c] = deck(j.a) ? [j.a, j.b] : [j.b, j.a];
        walk(a, b);
        walk(b, c);
        visit(c);
        walk(c, b);
        walk(b, a);
      }
    }
    try {
      // A second scene starts in the Council chamber, *not* a reset
      // on the far side of the closed door during the public route.
      const startDoor = upper
        ? t.joins.flatMap((j) => [j.a, j.b]).find((d) => d.id === "council")
        : t.entrance;
      if (!startDoor) throw Error("Missing Council entrance");
      const [x, y, z] = inward(startDoor);
      const start = w.reset(current(), [x, y + 1, z]);
      expect(start).toMatchObject({ kind: "Placed" });
      const initial = pose();
      visit(startDoor);
      expect(seen.size).toBe(upper ? 1 : t.joins.length - (t.transfer ? 1 : 0));
      expect([...seen].some((j) => j.a.id === "council" || j.b.id === "council")).toBe(
        upper || !t.transfer,
      );
      const end = pose();
      expect(end.support).toBe(initial.support);
      for (const k of [0, 1, 2]) expect(end.centre[k]).toBeCloseTo(initial.centre[k] ?? NaN, 5);
      for (const { a, b } of t.joins) {
        inspect(t, q, a);
        inspect(t, q, b);
      }
      console.log({ tick, rises, drops, leases, end });
      return { tick, rises, drops, leases };
    } finally {
      w.dispose();
    }
  });
}
it.each([false, true])(
  "walks through the docked doors; a separate landing stops at real closed leaves (upper parking: %s)",
  async (parkUp) => {
    const t = await buildTempleAssembly(parkUp ? 2 : 1, { parkUp });
    expect(t.joins).toHaveLength(36);
    expect(t.transfer?.parkedAt).toBe(parkUp ? "upper" : "lower");
    expect(await exercise(t, fixture(t))).toMatchObject({ rises: 163, drops: 163 });
    expect(await exercise(t, fixture(t), true)).toMatchObject({ rises: 0, drops: 0 });
  },
  45000,
);
it("still reaches the Council on foot and returns in the historical stair layout", async () => {
  const t = await buildTempleAssembly(1, { councilStairs: true });
  const setup = fixture(t);
  expect(t.joins).toHaveLength(35);
  expect(await exercise(t, setup)).toMatchObject({ rises: 268, drops: 268 });
}, 30000);
it("retains access after changing thresholds, floor rises, stair spacing and hangar occupancy on a transferred far build", async () => {
  const t = structuredClone(
    await buildTempleAssembly(2, {
      councilStairs: true,
      westRiser: 0.165,
      eastRiser: 0.18,
      terrace: 2.7,
      towerFlights: 6,
      towerSteps: 13,
      towerRise: 0.175,
      hallDepth: 43,
      hallWidth: 36,
      returnLength: 24.5,
      galleryBays: 5,
      wingLength: 27.5,
      east: false,
      cutaway: true,
    }),
  );
  expect(await exercise(t, fixture(t))).toMatchObject({ rises: 241, drops: 241 });
}, 30000);
it("cannot walk through a blocked threshold or a missing middle tread despite identical links, stairs and draw records", async () => {
  const t = await buildTempleAssembly(2);
  const setup = fixture(t);
  const panel = owner("seal");
  const exit = t.joins.flatMap((j) => [j.a, j.b]).find((d) => d.id === t.entrance.id);
  if (!exit) throw Error("Missing vestibule seam");
  const {
    at: [x, y, z],
    yaw,
    width,
    height,
  } = exit.socket;
  const corner = (side: number, h: number) => [
    x - side * Math.sin(yaw),
    y + h,
    z + side * Math.cos(yaw),
  ];
  const a = corner(-width / 2, 0),
    b = corner(width / 2, 0),
    c = corner(width / 2, height),
    d = corner(-width / 2, height);
  const solid = body(panel, new Float32Array([...a, ...b, ...c, ...a, ...c, ...d]));
  const trial = (bodies: ChamberBody[]) =>
    exercise(t, { ...setup, chamber: { ...setup.chamber, bodies } });
  await expect(trial([...setup.chamber.bodies, solid])).rejects.toMatchObject({
    cause: { kind: "Blocked", reason: "obstacle", owner: panel },
  });
  const f = setup.flights.get("west-lower")?.[0];
  if (!f) throw Error("Missing first flight");
  const broken = setup.chamber.bodies.map((b) => {
    if (b.owner !== f.stair) return b;
    const { positions: p, indices } = b.contact;
    const h = f.first[1] + 3 * f.rise;
    const kept = indices.filter((i) => Math.abs((p[3 * i + 1] ?? NaN) - h) > 0.001);
    expect(indices.length - kept.length).toBe(6);
    return { ...b, contact: { positions: p, indices: kept } };
  });
  await expect(trial(broken)).rejects.toMatchObject({
    cause: { kind: "Blocked", reason: "unsupported" },
  });
}, 30000);
