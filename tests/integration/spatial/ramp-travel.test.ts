import { parseDurableId } from "@scenurgy/contracts";
import type { Point } from "@scenurgy/generation/routes/mesh";
import {
  verifyDirectedRoadNetwork,
  type RoadNetworkDemand,
} from "@scenurgy/generation/routes/road-network";
import { expect, it } from "vitest";
import { withNativeContacts, type ContactQueries } from "../physics/native-contact-chamber";
import { mesh, type Block, type Frame, type Stream } from "./road-volumes";

const id = (name: string) => parseDurableId("metro:" + name, "");
const frame = id("ramp");
const sections = [-58, -48, -16, 16, 48, 58] as const;
const height = (x: number) => (3 / 64) * Math.max(0, Math.min(96, x + 48));

/** A 96 m climb between two ten-metre landings, with exactly representable
 * survey vertices. Use three distinct incline owners to exercise handoffs
 * and keep each neighbour inside the solver's bounded local coordinates.
 * @param rotated - Exchange travel and transverse axes and shift the whole survey.
 * @param fault - Remove only a portion of the collision floor, not a graph edge. */
function roads(rotated: boolean, fault?: "shoulder" | "landing") {
  const place: Frame = rotated
    ? (x, y, z) => [5.25 + z, -1.5 + y, 13 - x]
    : (x, y, z) => [-6.5 + x, 1.25 + y, z - 7.5];
  const terrain: Frame = (x, y, z) => place(x, y + height(x), z);
  const station = (i: number) => id("stop" + String(i));
  const stops = sections.map((x, i) => {
    const [a, b, c] = terrain(x, 0, 0);
    const atMm: Point = [1000 * a, 1000 * b, 1000 * c];
    return { id: station(i), atMm };
  });
  const links = sections.slice(1).map((end, i) => {
    const start = sections[i];
    if (start === undefined) throw Error("Missing start station");
    const slab = (a: number, b: number, side = 2.5): Block => [a, -0.5, -2.5, b, 0, side];
    const full = [slab(start, end)];
    // A hidden notch in one wheel track leaves the central stripe intact.
    const contacts =
      fault === "shoulder" && i === 2
        ? [slab(start, 0), slab(0, 8, 1.5), slab(8, end)]
        : fault === "landing" && i === 0
          ? [slab(start, end - 0.25)]
          : full;
    return {
      id: id("lane" + String(i)),
      from: station(i),
      to: station(i + 1),
      mode: height(start) === height(end) ? "level" : "ramp",
      traffic: "both",
      mesh: {
        frame,
        geometry: mesh(terrain, full, "geometry"),
        collision: mesh(terrain, contacts, "collision"),
      },
    } as const;
  });
  const demand: RoadNetworkDemand = {
    frame,
    stops,
    links,
    required: [
      { from: station(0), to: station(5) },
      { from: station(5), to: station(0) },
    ],
    widthMm: 4000,
    headroomMm: 3500,
    gradePermille: 47,
  };
  return { demand, terrain, links };
}

type Fixture = ReturnType<typeof roads>;

/** All five solids occupy the same native scene. No interpolation result,
 * renderer pick or symbolic road name may stand in for a physical hit.
 * @param scene - Installed test roads. @param stream - One independent materialization.
 * @param check - Synchronous inspection; the chamber retires every body immediately after it. */
async function inspect(scene: Fixture, stream: Stream, check: (queries: ContactQueries) => void) {
  await withNativeContacts(
    {
      frame,
      covered: { min: [-96, -10, -96], max: [96, 16, 96] },
      bodies: scene.links.map((link) => ({ owner: link.id, contact: link.mesh[stream] })),
      profile: { radius: 0.25, height: 3, maxDistance: 128, endpointError: 1e-5 },
    },
    check,
  );
}

it.each([false, true])(
  "measures five joined solids and a 46.875‰ climb in both directions, yawed: %s",
  async (rotated) => {
    const scene = roads(rotated);
    const { terrain: p, demand, links } = scene;
    const path = links.map((link) => link.id);
    expect(verifyDirectedRoadNetwork(demand)).toEqual({
      kind: "Verified",
      paths: [path, [...path].reverse()],
    });
    expect(verifyDirectedRoadNetwork({ ...demand, gradePermille: 46 })).toMatchObject({
      kind: "Rejected",
      reason: "Geometry",
      physical: { reason: "Grade" },
    });
    for (const stream of ["geometry", "collision"] as const)
      await inspect(scene, stream, ({ ray, sweep }) => {
        for (const side of [-1.75, 0, 1.75]) {
          // Continuous column sweeps traverse both internal incline joints.
          // Three centimetres separate the rounded test probes from their own slope.
          for (const [start, end] of [
            [-56, -48],
            [-48, 48],
            [48, 56],
          ] as const) {
            const a = p(start, 1.53, side),
              b = p(end, 1.53, side);
            expect(sweep(a, b)).toMatchObject({ kind: "Clear" });
            expect(sweep(b, a)).toMatchObject({ kind: "Clear" });
          }
          for (const [index, link] of links.entries()) {
            const start = sections[index],
              end = sections[index + 1];
            if (start === undefined || end === undefined) throw Error("Incomplete link");
            const sample = (x: number) => {
              const hit = ray(p(x, 0.25, side), p(x, -0.25, side));
              if (
                hit.kind !== "Hit" ||
                hit.owner !== link.id ||
                Math.abs(hit.position[1] - p(x, 0, side)[1]) > 1e-4
              )
                throw Error(JSON.stringify({ stream, index, x, side, hit }));
            };
            // Check both sides of each seam, rather than asking Havok to break
            // an arbitrary tie at a vertex that belongs to two adjacent bodies.
            sample(start + 1 / 32);
            for (let x = start + 0.25; x < end; x += 0.25) sample(x);
            sample(end - 1 / 32);
          }
        }
      });
  },
);

it.each([
  ["shoulder", 2, 4, 1.75],
  ["landing", 0, -48.125, 0],
] as const)(
  "refuses an unbacked %s even with complete visible pavement",
  async (fault, index, x, side) => {
    const scene = roads(true, fault);
    const { terrain: p, demand, links } = scene;
    const link = links[index];
    if (!link) throw Error("Missing damaged link");
    expect(verifyDirectedRoadNetwork(demand)).toMatchObject({
      kind: "Rejected",
      reason: "Geometry",
      link: link.id,
      physical: { reason: "MissingSupport", stream: "collision" },
    });
    for (const stream of ["geometry", "collision"] as const)
      await inspect(scene, stream, ({ ray }) => {
        const support = (offset: number) => ray(p(x, 0.25, offset), p(x, -0.25, offset));
        const hit = { kind: "Hit", owner: link.id };
        if (fault === "shoulder") expect(support(0)).toMatchObject(hit);
        expect(support(side)).toMatchObject(stream === "geometry" ? hit : { kind: "Miss" });
      });
  },
);
