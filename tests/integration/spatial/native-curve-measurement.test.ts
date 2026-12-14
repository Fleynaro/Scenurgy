import { describe, expect, it } from "vitest";
import { parseDurableId, type Vec3 } from "@scenurgy/contracts";
import {
  measureCurvedStrip,
  type CurvedStripSource,
} from "@scenurgy/generation/routes/curved-strip";
import { checkRoadJoin, buildRoadway } from "@scenurgy/routes-pack/roadway";
import { surveyRouteCurve } from "@scenurgy/routes-pack/roadway/curve-survey";
import { routeFrame, shift, offset, type RoutePath } from "@scenurgy/routes-pack/core";
import { withNativeContacts } from "../physics/native-contact-chamber";

const id = (suffix: string) => parseDurableId("curve-measurement:" + suffix, "");
const frame = id("scope");
const cases = [
  {
    origin: [-12, 2, -8],
    heading: 0,
    length: 28,
    bend: 90,
    rise: 2,
    easing: 1,
    width: 3.25,
    radius: 15500,
  },
  {
    origin: [-37, 4, -14],
    heading: 33,
    length: 37,
    bend: -64,
    rise: 2.375,
    easing: 1,
    width: 3.5,
    radius: 30000,
  },
] as const satisfies readonly (RoutePath & { readonly width: number; readonly radius: number })[];

type Curve = (typeof cases)[number];
type Native = Awaited<ReturnType<typeof buildRoadway>>;
function contact(positions: Float32Array) {
  return { positions, indices: Uint16Array.from({ length: positions.length / 3 }, (_, i) => i) };
}
function source(name: string, owner: Native): CurvedStripSource {
  return { frame, id: id(name), geometry: owner.meshes, collision: [contact(owner.contact)] };
}
async function course(value: Curve) {
  const { width, radius, ...path } = value;
  const wanted = surveyRouteCurve(path, width);
  if (!wanted) throw Error("Curve not admitted for measurement");
  const edits = {
    laneWidth: width,
    lanes: 1,
    shoulder: 0,
    walkLeft: 0,
    walkRight: 0,
    stripe: 0,
    edgeLine: 0,
    doubleLine: 0,
    reflectorPitch: 0,
    crackDensity: 0,
  };
  const start = routeFrame(path, 0),
    end = routeFrame(path, 1);
  const [bend, from, to] = await Promise.all([
    buildRoadway(path, edits),
    buildRoadway(
      { origin: shift(start.center, start.forward, -4), heading: path.heading, length: 4 },
      edits,
    ),
    buildRoadway({ origin: end.center, heading: path.heading + path.bend, length: 4 }, edits),
  ]);
  expect(checkRoadJoin(from.ports.slice(1), bend.ports.slice(0, 1)).ok).toBe(true);
  expect(checkRoadJoin(bend.ports.slice(1), to.ports.slice(0, 1)).ok).toBe(true);
  return {
    path,
    proof: {
      frame,
      ...wanted,
      minWidthMm: width * 1000 - 50,
      minInsideRadiusMm: radius,
      gradePermille: 150,
      headroomMm: 2500,
    },
    curved: source("curved", bend),
    ends: [source("from", from), source("to", to)] as const,
    native: bend,
  };
}

describe("exact swept Routes curve surface evidence", () => {
  it.each(cases)(
    "measures two independent full-width native mouths and all bays for bend $bend",
    async (profile) => {
      const { path, proof, curved, ends } = await course(profile);
      const measured = measureCurvedStrip(proof, curved, ends, []);
      expect(measured).toMatchObject({ kind: "Measured", bays: proof.cuts.length - 1 });
      if (measured.kind === "Measured")
        expect(measured.maximumGradePermille).toBeGreaterThan(
          (1000 * profile.rise) / profile.length,
        );
      const middle = routeFrame(path, 0.5);
      const samples = [...proof.cuts.slice(1, 2), ...proof.cuts.slice(-2, -1)].flatMap((pair) =>
        [0.15, 0.5, 0.85].map(
          (q): Vec3 => [
            pair[0][0] + q * (pair[1][0] - pair[0][0]),
            pair[0][1] + q * (pair[1][1] - pair[0][1]),
            pair[0][2] + q * (pair[1][2] - pair[0][2]),
          ],
        ),
      );
      const first = routeFrame(path, 0),
        last = routeFrame(path, 1);
      const outside = [-0.33, 0, 0.33].flatMap((fraction) => [
        {
          p: shift(offset(first, profile.width * fraction), first.forward, -0.125),
          owner: ends[0].id,
        },
        {
          p: shift(offset(last, profile.width * fraction), last.forward, 0.125),
          owner: ends[1].id,
        },
      ]);
      for (const stream of ["geometry", "collision"] as const)
        await withNativeContacts(
          {
            frame,
            covered: { min: [-80, 0, -80], max: [80, 18, 80] },
            bodies: [curved, ...ends].flatMap((owner) =>
              owner[stream].map((mesh) => ({ owner: owner.id, contact: mesh })),
            ),
            profile: { radius: 0.21, height: 2, maxDistance: 14, endpointError: 1e-5 },
          },
          ({ ray }) => {
            for (const p of [...samples, middle.center]) {
              const hit = ray([p[0], p[1] + 2, p[2]], [p[0], p[1] - 1, p[2]]);
              expect(hit).toMatchObject({ kind: "Hit", owner: curved.id });
              if (hit.kind === "Hit") expect(Math.abs(hit.position[1] - p[1])).toBeLessThan(0.01);
            }
            for (const { p, owner } of outside) {
              expect(ray([p[0], p[1] + 1, p[2]], [p[0], p[1] - 0.1, p[2]])).toMatchObject({
                kind: "Hit",
                owner,
              });
            }
          },
        );
    },
  );

  it("rejects the tolerance edge, inner grade and a mask hiding missing native shoulder faces", async () => {
    const { proof, curved, ends, native } = await course(cases[0]);
    expect(measureCurvedStrip({ ...proof, minWidthMm: 3250 }, curved, ends, [])).toMatchObject({
      reason: "Width",
    });
    expect(
      measureCurvedStrip({ ...proof, minInsideRadiusMm: 17000 }, curved, ends, []),
    ).toMatchObject({ reason: "Radius" });
    expect(measureCurvedStrip({ ...proof, gradePermille: 105 }, curved, ends, [])).toMatchObject({
      reason: "Grade",
    });
    // The native contact exporter packs shell faces before the actual lane.
    // Delete only the final native traffic triangle; visually both cuts survive.
    const missing = { ...curved, collision: [contact(native.contact.slice(0, -9))] };
    expect(measureCurvedStrip(proof, missing, ends, [])).toMatchObject({
      reason: "Floor",
      stream: "collision",
    });
  });

  it("rejects a native-only wall on the inside, and a moved independent receiving mouth", async () => {
    const { proof, curved, ends, native } = await course(cases[1]);
    const cut = proof.cuts[Math.floor(proof.cuts.length / 2)];
    if (!cut) throw Error("No middle cut");
    const [a, b] = cut;
    const p: Vec3 = [0.8 * a[0] + 0.2 * b[0], a[1], 0.8 * a[2] + 0.2 * b[2]];
    const q: Vec3 = [0.6 * a[0] + 0.4 * b[0], a[1], 0.6 * a[2] + 0.4 * b[2]];
    const wall = Float32Array.from([
      p[0],
      p[1] + 0.3,
      p[2],
      q[0],
      q[1] + 0.3,
      q[2],
      q[0],
      q[1] + 1,
      q[2],
    ]);
    const obstructed: CurvedStripSource = {
      frame,
      id: id("separate-occupied-edge"),
      geometry: [contact(wall.map((v, i) => (i % 3 === 1 ? v + 5 : v)))],
      collision: [contact(wall)],
    };
    expect(measureCurvedStrip(proof, curved, ends, [obstructed])).toMatchObject({
      reason: "Clearance",
      stream: "collision",
    });
    const selfObstruction = Float32Array.from([...native.contact, ...wall]);
    expect(
      measureCurvedStrip(proof, { ...curved, collision: [contact(selfObstruction)] }, ends, []),
    ).toMatchObject({
      reason: "Clearance",
      stream: "collision",
    });
    const shifted = {
      ...ends[1],
      collision: ends[1].collision.map((mesh) => ({
        ...mesh,
        positions: mesh.positions.map((v, i) => (i % 3 === 1 ? v + 0.125 : v)),
      })),
    };
    expect(measureCurvedStrip(proof, curved, [ends[0], shifted], [])).toMatchObject({
      reason: "Port",
      stream: "collision",
    });
  });
});
