import { assert, expect, it } from "vitest";
import { parseDurableId, type DurableId, type Vec3 } from "@scenurgy/contracts";
import { inspectRouteStrip } from "@scenurgy/generation/routes/strip";
import { verifyWalkJoint } from "@scenurgy/generation/routes/joint";
import { readFaces, type RouteMesh } from "@scenurgy/generation/routes/mesh";
import { verifyTerrainWalk } from "@scenurgy/nature-pack";
import {
  baseFinish,
  buildModule,
  matchPassageEndpoint,
  type Cell,
  type Run,
  type Socket,
} from "@scenurgy/levels-pack";
import { build, fixture, frame, rock } from "../nature/volume-fixture";
import { withNativeContacts } from "../physics/native-contact-chamber";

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
const loft = parseDurableId("test:loft", ""),
  link = parseDurableId("test:adit", "");
const socket: Socket = {
  at: [4, 3, 0],
  yaw: 0,
  via: "adit",
  width: 3,
  height: 3,
  profile: "square",
};
const room: Cell = {
  id: "loft",
  at: [0, 3, 0],
  width: 8,
  depth: 8,
  height: 4,
  shape: "box",
  finish,
  ports: [socket],
  outline: [
    [-4, -4],
    [4, -4],
    [4, 4],
    [-4, 4],
  ],
};
const run: Run = {
  id: "adit",
  from: "loft",
  to: "rock",
  a: socket,
  b: { ...socket, yaw: Math.PI, at: [12, 3, 0] },
  length: 8,
  turn: 0,
  steps: 0,
  finish,
  door: "none",
  open: true,
};
const walker = { widthMm: 700, heightMm: 1800, reachMm: 500 };
const signal = new AbortController().signal;
type Module = Awaited<ReturnType<typeof buildModule>>;

/** Keep every triangle in its original winding for the independent native oracle. */
function raw(positions: Float32Array): RouteMesh {
  return { positions, indices: Uint32Array.from({ length: positions.length / 3 }, (_, i) => i) };
}
function bodies(source: Module) {
  const values: number[] = [];
  for (const { indices, positions } of source.mesh)
    for (const index of indices) {
      if (3 * index + 3 > positions.length) throw Error("Absent visual vertex");
      values.push(...positions.subarray(3 * index, 3 * index + 3));
    }
  return { geometry: raw(new Float32Array(values)), collision: raw(source.contact) };
}

/** All endpoint reaches AND every intervening strip are in this closed box.
 * Drop only provably disjoint triangles before the exact lattice reader.
 * No class/normal filters, snapping, clipping, or made-up fill triangles. */
function candidates(input: RouteMesh): RouteMesh {
  const xyz: number[] = [];
  for (let i = 0; i < input.indices.length; i += 3) {
    const corners = Array.from(input.indices.subarray(i, i + 3), (index) =>
      input.positions.subarray(3 * index, 3 * index + 3),
    );
    assert(
      corners.length === 3 && corners.every((v) => v.length === 3 && v.every(Number.isFinite)),
    );
    const outside = (axis: number, min: number, max: number) => {
      const points = corners.map((q) => q.at(axis) ?? NaN);
      return Math.max(...points) < min || Math.min(...points) > max;
    };
    if (outside(0, 2, 19) || outside(1, 3, 4.8) || outside(2, -0.35, 0.35)) continue;
    for (const corner of corners) xyz.push(...corner);
  }
  return raw(new Float32Array(xyz));
}

/** Only the actual attachment frame nominates the candidate, and
 * only the surveyed walker width is ever claimed, not its full decorative opening. */
function side(body: ReturnType<typeof bodies>, provider: Module, id: string) {
  const port = provider.construction.attachments.find((p) => p.id === id);
  assert(port && port.required && port.contract === "levels:Passage" && port.version === 1);
  const {
    position: [x, y, z],
    rotation: [i, j, k, w],
  } = port.pose;
  assert(i === 0 && k === 0 && Math.abs(2 * j * w) < 1e-12 && Math.abs(w * w + j * j - 1) < 1e-12);
  return {
    frame,
    at: [x * 1000, y * 1000, z * 1000] as const,
    axis: "x" as const,
    direction: w * w > j * j ? (1 as const) : (-1 as const),
    widthMm: walker.widthMm,
    geometry: candidates(body.geometry),
    collision: candidates(body.collision),
  };
}

const intruder = parseDurableId("test:intruder", "");
const box: Cell = {
  ...room,
  id: "closed",
  at: [8, 3, 0],
  ports: [],
  width: 4,
  depth: 4,
  outline: [
    [6, -2],
    [10, -2],
    [10, 2],
    [6, 2],
  ],
};

function strip(owner: DurableId, x0: number, x1: number) {
  const u0 = (x0 - 4) * 2000,
    u1 = (x1 - 4) * 2000;
  return {
    support: {
      owner,
      patch: { normal: 1, sign: 1, plane: 0, u: 0, v: 2, u0, u1, v0: -700, v1: 700 },
    },
    clearance: { min: [u0, 0, -700], max: [u1, 3600, 700], omitUpperX: false },
  } as const;
}
function faces(body: RouteMesh) {
  const exact = readFaces(body, [8000, 6000, 0]);
  if (typeof exact === "string") throw Error(exact);
  return exact;
}

/** Exercise each *complete*, not broad-phase filtered, delivered mesh.
 * The control bodies cannot change the positive support or joint inputs. */
async function native(a: RouteMesh, b: RouteMesh, c: RouteMesh, extra?: RouteMesh) {
  const bodies = [
    { owner: loft, contact: a },
    { owner: link, contact: b },
    { owner: rock, contact: c },
  ];
  if (extra) bodies.push({ owner: intruder, contact: extra });
  await withNativeContacts(
    {
      frame,
      bodies,
      covered: { min: [-8, -1, -8], max: [28, 12, 8] },
      profile: { radius: 0.35, height: 1.8, maxDistance: 32, endpointError: 1e-5 },
    },
    (q) => {
      const start: Vec3 = [2, 3.91, 0],
        end: Vec3 = [19, 3.91, 0];
      if (extra) {
        expect(q.sweep(start, end)).toMatchObject({
          kind: "Blocked",
          initial: false,
          owner: intruder,
        });
        return;
      }
      expect(q.sweep(start, end).kind).toBe("Clear");
      expect(q.sweep(end, start).kind).toBe("Clear");
      for (const x of [2, 3.98, 4.02, 8, 11.98, 12.02, 16.98, 17.02, 19]) {
        const hit = q.ray([x, 3.2, 0], [x, 2.8, 0]);
        assert(hit.kind === "Hit" && hit.normal[1] > 0.99);
        expect(hit.owner).toBe(x < 4 ? loft : x < 12 ? link : rock);
        expect(hit.position[1]).toBeCloseTo(3, 4);
      }
      expect(q.ray([19, 4, 0], [19, 7, 0])).toMatchObject({ kind: "Hit", owner: rock });
    },
  );
}

it.each([0, 2] as const)(
  "surveys a named raised Levels socket, external run and Nature cut at LOD %i, without a World grant",
  async (lod) => {
    const [chamber, bridge, closed, obstacle] = await Promise.all([
      buildModule(room, 45, lod),
      buildModule(run, 45, lod),
      buildModule({ ...room, ports: [] }, 45, lod),
      buildModule(box, 45, lod),
    ]);
    expect(matchPassageEndpoint(socket, run)).toBe(0);
    expect(closed.construction.attachments).toHaveLength(0);
    const a = bodies(chamber),
      b = bodies(bridge),
      sealed = bodies(closed),
      mid = bodies(obstacle);
    // This detached field carries a fixture pin. Nothing here grants a World cut,
    // authenticates a substrate replacement or opens an installed Site terminal.
    const { q, p } = fixture(),
      field = { ...q, originMm: [12000, 1000, -5500] as const };
    const c = build(field),
      survey = verifyTerrainWalk(field, { ...p, outsideCells: 5 }, c);
    assert(survey.kind === "Verified");
    expect(survey.fromMm).toEqual([12000, 3000, 0]);
    const entrance = {
      ...c,
      at: survey.fromMm,
      direction: -1 as const,
      axis: "x" as const,
      widthMm: survey.metrics.clearWidthMm,
    };
    const source = side(a, chamber, "cell.loft.port.adit"),
      start = side(b, bridge, "link.adit.port.0"),
      end = side(b, bridge, "link.adit.port.1");
    expect(source).toMatchObject({ at: [4000, 3000, 0], direction: 1 });
    expect(end.direction).toBe(1);
    expect(verifyWalkJoint(source, start, walker, signal)).toEqual({ kind: "Verified" });
    expect(verifyWalkJoint(end, entrance, walker, signal)).toEqual({ kind: "Verified" });
    for (const stream of ["geometry", "collision"] as const) {
      // Swap just one stream for the same port's intact wall.
      const wrong = { ...source, [stream]: candidates(sealed[stream]) };
      expect(verifyWalkJoint(wrong, start, walker, signal)).toMatchObject({
        kind: "Rejected",
        reason: "Obstruction",
        stream,
      });
      const readers = new Map([
        [loft, faces(source[stream])],
        [link, faces(start[stream])],
        [rock, faces(c[stream])],
      ]);
      const full = strip(link, 4, 12);
      for (const leg of [strip(loft, 2, 4), full, strip(rock, 12, 19)])
        expect(inspectRouteStrip(readers, leg)).toBeUndefined();
      // A third party can occupy the middle while both endpoints remain unchanged.
      readers.set(intruder, faces(candidates(mid[stream])));
      for (const edge of [strip(link, 4, 4.5), strip(link, 11.5, 12)])
        expect(inspectRouteStrip(readers, edge)).toBeUndefined();
      expect(inspectRouteStrip(readers, full)).toBe("Obstruction");
      await native(a[stream], b[stream], c[stream]);
      await native(a[stream], b[stream], c[stream], mid[stream]);
    }
  },
);
