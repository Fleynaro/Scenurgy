import { expect, it } from "vitest";
import { openVectorGeneration, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { LIMITS } from "@scenurgy/generation-pack/authoring";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";

/** Exercise real terrain triangles in the transition from a broad graded
 * corridor to hillside housing. The retained area includes the house and
 * porch, not just the narrower building and not the sloping approach. */
it("supports a live 1.20 m terrace and returns its walk and drive to the street", async () => {
  const sample = urbanExamples.find((e) => e.name === "Hillside homes")?.map;
  if (!sample) throw Error("Missing hillside example");
  const map: VectorMap = {
    ...sample,
    seed: 73104,
    features: sample.features.map((f) =>
      f.id === "Contour" && f.kind === "line" ? { ...f, width: 18 } : f,
    ),
  };
  const stamp = { page: { x: -1, z: 0 }, epoch: 1, revision: 1, lod: 0 as const };
  const result = await openVectorGeneration(map).page({ page: stamp.page, lod: stamp.lod });
  expect(result.issues).toEqual([]);
  expect(packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp))).toBeLessThan(
    LIMITS.pageBytes,
  );
  const home = result.instances.find(
    (i) => i.classId === "house" && Math.hypot(i.at.x + 50, i.at.z - 82) < 1,
  );
  if (!home) throw Error("Missing dwelling above the retained terrace");
  const pad = result.instances.find((i) => i.id === home.id + ":paving");
  if (!pad?.params) throw Error("Missing graded approach");
  const params = pad.params,
    side = Number(params.width) / 2,
    edge = Number(params.depth) / 2;
  const front = edge - Number(params.apron),
    door = front - Number(params.garden),
    sill = door + Number(params.landing);
  const land = surfaceFor(map);
  const at = (origin: XZ, x: number, z: number, yaw = pad.yaw) => ({
    x: origin.x + x * Math.cos(yaw) + z * Math.sin(yaw),
    z: origin.z - x * Math.sin(yaw) + z * Math.cos(yaw),
  });
  const footing = land.bearing([
    at(pad.at, -side, -edge),
    at(pad.at, side, -edge),
    at(pad.at, side, sill),
    at(pad.at, -side, sill),
  ]);
  if (!footing) throw Error("Missing ground support");
  expect(footing.max - footing.min).toBeCloseTo(1.2038, 3);
  expect(home.at.y - footing.max).toBeCloseTo(0.074, 4);
  const drive = Number(params.drive);
  expect(Math.abs(drive)).toBeGreaterThan(3);
  let lowest = Infinity,
    near = 0,
    far = 0,
    kerb = 0;
  const apron = new Map<string, { a: number; b: number }[]>();
  for (const m of pad.meshes) {
    if (!m.normals) throw Error("Missing grade normals");
    let a = Infinity,
      b = -Infinity,
      left = Infinity,
      right = -Infinity;
    for (let k = 0; k < m.positions.length; k += 3) {
      const x = Number(m.positions[k]),
        z = Number(m.positions[k + 2]),
        y = pad.at.y + Number(m.positions[k + 1]);
      lowest = Math.min(y, lowest);
      if (Number(m.normals[k + 1]) < 0.9) continue;
      const ground = land.groundAt(at(pad.at, x, z));
      expect(y).toBeGreaterThan(ground + 0.01);
      if (z <= sill + 0.001) {
        expect(y).toBeCloseTo(home.at.y, 4);
        near++;
      }
      if (z > edge - 0.001) {
        kerb = Math.max(kerb, Math.abs(ground + 0.23 - y));
        far++;
      }
      a = Math.min(a, z);
      b = Math.max(b, z);
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
    for (const [name, x] of [
      ["path", 0],
      ["drive", drive],
    ] as const) {
      // Follow the physical opening through the public walk, not a line
      // projected over a lawn or the retaining wall.
      if (
        !(m.part.startsWith(name) || m.part.startsWith("walk")) ||
        left > x - 0.8 ||
        right < x + 0.8
      )
        continue;
      const spans = apron.get(name) ?? [];
      spans.push({ a, b });
      apron.set(name, spans);
    }
  }
  expect(near).toBeGreaterThan(0);
  expect(far).toBeGreaterThan(0);
  expect(kerb).toBeLessThan(0.05);
  expect(footing.min - lowest).toBeGreaterThan(0.15);
  for (const [name, end] of [
    ["path", front + 1.9],
    ["drive", edge],
  ] as const) {
    let covered = door;
    for (const span of (apron.get(name) ?? []).sort((a, b) => a.a - b.a)) {
      expect(span.a).toBeLessThanOrEqual(covered + 0.001);
      covered = Math.max(covered, span.b);
    }
    expect(covered).toBeCloseTo(end, 3);
  }
}, 30000);
