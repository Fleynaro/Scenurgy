import { expect, it, vi } from "vitest";
import type {
  Area,
  Line,
  PageResult,
  VectorMap,
  XZ,
} from "@scenurgy/generation-pack";
import {
  LIMITS,
  owner,
  validateMap,
} from "@scenurgy/generation-pack/authoring";
import {
  isComputeReply,
  type ComputeCommand,
} from "../../../apps/client/compute/compute-protocol";
import type { PageWork } from "../../../apps/client/generation/generation.worker";
import {
  packetBytes,
  readPacket,
  type Stamp,
} from "../../../apps/client/generation/packet";
import { createFeature } from "../../../apps/client/generation/vectors";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";

const xy = (x: number, z: number): XZ => ({ x, z });
const points = (pairs: readonly (readonly [number, number])[]) =>
  pairs.map(([x, z]) => xy(x, z));

function restore(source: VectorMap): VectorMap {
  const saved = validateMap(JSON.parse(JSON.stringify(source)) as unknown);
  expect(saved.issues).toEqual([]);
  if (!saved.map)
    throw Error("The Editor document did not survive export and import");
  return saved.map;
}

function drawing() {
  const features: (Area | Line)[] = [];
  const map: VectorMap = {
    version: 1,
    mode: "exterior",
    seed: 48362,
    context: { era: "modern", density: 0.31, urbanSpread: 0, urbanRelief: 0 },
    features,
  };
  function area(
    role: Area["role"],
    coordinates: Parameters<typeof points>[0],
    context?: Area["context"],
  ) {
    const feature = createFeature(map, "area", role, points(coordinates), 0);
    if (feature?.kind !== "area")
      throw Error("Missing Editor area tool: " + role);
    features.push({ ...feature, ...(context && { context }) });
  }
  function line(
    role: Line["role"],
    coordinates: Parameters<typeof points>[0],
    width: number,
    continuation?: Line["continuation"],
  ) {
    const feature = createFeature(map, "line", role, points(coordinates), 0);
    if (feature?.kind !== "line")
      throw Error("Missing Editor line tool: " + role);
    const stroke: Line = {
      ...feature,
      width,
      ...(continuation && { continuation }),
    };
    features.push(stroke);
    return stroke;
  }
  area(
    "city",
    [
      [-804, -464],
      [-262, -440],
      [-256, 217],
      [-722, 255],
      [-795, -91],
    ],
    { region: "american", density: 0.47, cost: 0.52 },
  );
  area(
    "city",
    [
      [273, -462],
      [806, -421],
      [844, 280],
      [397, 334],
      [252, 132],
    ],
    { region: "russia", density: 0.52, cost: 0.46 },
  );
  const west = line(
    "river",
    [
      [-568, -392],
      [-529, -244],
      [-492, -54],
    ],
    22,
    "end",
  );
  const east = line(
    "river",
    [
      [486, -171],
      [470, 17],
      [433, 185],
    ],
    34,
    "start",
  );
  area("lake", [
    [-33, 210],
    [-17, 193],
    [46, 206],
    [69, 244],
    [33, 274],
    [-9, 262],
  ]);
  line(
    "road",
    [
      [-745, -171],
      [-615, -177],
    ],
    11,
  );
  line(
    "road",
    [
      [592, -84],
      [740, -62],
    ],
    13,
  );
  return { map: restore(map), west, east };
}

/** Intersect the installed indexed draw, not the terrain's planning sampler. */
function wet(result: PageResult, point: XZ): boolean {
  const sign = (a: XZ, b: XZ) =>
    (b.x - a.x) * (point.z - a.z) - (b.z - a.z) * (point.x - a.x);
  for (const item of result.instances) {
    if (item.classId !== "water") continue;
    const c = Math.cos(item.yaw),
      s = Math.sin(item.yaw);
    for (const mesh of item.meshes) {
      if (mesh.part !== "water") continue;
      const p = mesh.positions,
        k = mesh.indices;
      const vertex = (i: number) =>
        xy(
          item.at.x + c * p[3 * i]! + s * p[3 * i + 2]!,
          item.at.z - s * p[3 * i]! + c * p[3 * i + 2]!,
        );
      for (let j = 0; j < k.length; j += 3) {
        const a = vertex(k[j]!),
          b = vertex(k[j + 1]!),
          d = vertex(k[j + 2]!);
        const u = sign(a, b),
          v = sign(b, d),
          w = sign(d, a);
        if (
          Math.abs(u + v + w) > 1e-7 &&
          (Math.min(u, v, w) >= -1e-5 || Math.max(u, v, w) <= 1e-5)
        )
          return true;
      }
    }
  }
  return false;
}

function crossing(tail: Line, z: number): XZ {
  for (let i = 1; i < tail.points.length; ++i) {
    const a = tail.points[i - 1]!,
      b = tail.points[i]!;
    if ((a.z - z) * (b.z - z) >= 0) continue;
    return xy(a.x + (b.x - a.x) * ((z - a.z) / (b.z - a.z)), z);
  }
  throw Error(
    "The independently extended river must cross its signed owner edge: " +
      tail.id,
  );
}

it("removes only one opted-in river tail in an exported two-city Editor map", async () => {
  const { map, west, east } = drawing();
  const omitWest = restore({
    ...map,
    features: map.features.map((f) => {
      if (f.kind !== "line" || f.id !== west.id) return f;
      const { continuation: _continuation, ...literal } = f;
      return literal;
    }),
  });
  const { prepared, issues } = prepareMap(map);
  expect(issues).toEqual([]);
  if (!prepared) throw Error("Missing prepared mixed city map");
  expect(prepared.contextAt(xy(-700, -173)).region).toBe("american");
  expect(prepared.contextAt(xy(656, -72)).region).toBe("russia");
  expect(omitWest.features.filter((f) => f.id !== west.id)).toEqual(
    map.features.filter((f) => f.id !== west.id),
  );
  const tail = (source: Line, end: "start" | "end") => {
    const raised = prepared.map.features.find(
      (f) => f.id === `~auto:river-extension:${source.id}:${end}`,
    );
    if (raised?.kind !== "line")
      throw Error("Missing independently opted-in river tail: " + source.id);
    expect(raised.width).toBe(source.width);
    expect(raised.points[0]).toEqual(
      end === "start" ? source.points[0] : source.points.at(-1),
    );
    return raised;
  };
  const pair = ({ x, z }: XZ, clearance: number, side: "west" | "east") =>
    [-0.04, 0.04].map((offset) => ({
      side,
      at: xy(x, z + offset),
      dry: xy(x - clearance, z + offset),
    }));
  const probes = [
    ...pair(crossing(tail(west, "end"), 0), 27, "west"),
    ...pair(crossing(tail(east, "start"), -256), 36, "east"),
    { side: "lake" as const, at: xy(18, 231), dry: xy(86, 231) },
  ];

  // Run the production worker entry and real host decoder. This small
  // adapter supplies only transport; neither producer nor draw is mocked.
  let listener: ((event: { data: unknown }) => void) | undefined;
  let receive: ((value: unknown) => void) | undefined;
  vi.stubGlobal("self", {
    addEventListener(kind: string, callback: typeof listener) {
      if (kind === "message") listener = callback;
    },
    postMessage(data: unknown, transfer: Transferable[] = []) {
      if (!receive) throw Error("Unsolicited vector reply");
      receive(structuredClone(data, { transfer }));
    },
  });
  try {
    await import("../../../apps/client/generation/generation.worker");
    let epoch = 0;
    async function sample(
      source: VectorMap,
      reverse: boolean,
      revision: number,
    ) {
      const result = [];
      for (const probe of reverse ? [...probes].reverse() : probes) {
        const page = owner(probe.at);
        expect(owner(probe.dry)).toEqual(page);
        const stamp: Stamp = { page, lod: 2, revision, epoch: ++epoch };
        const input: PageWork = {
          map: source,
          stamp,
          trace: {
            traceparent:
              "00-0123456789abcdeffedcba9876543210-0011223344556677-00",
          },
        };
        const command: ComputeCommand = {
          kind: "compute.run",
          version: 1,
          id: epoch,
          input,
        };
        const reply = await new Promise<unknown>((resolve) => {
          if (!listener) throw Error("Missing worker message listener");
          receive = resolve;
          listener({ data: structuredClone(command) });
        });
        receive = undefined;
        if (
          !isComputeReply(reply) ||
          reply.kind !== "compute.completed" ||
          reply.id !== epoch
        )
          throw Error("Worker failed to complete the requested river owner");
        const packet = readPacket(reply.output, stamp, "frame");
        expect(packet.result.issues).toEqual([]);
        const bytes = packetBytes(packet);
        expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
        expect(wet(packet.result, probe.dry)).toBe(false);
        result.push({
          page,
          bytes,
          dependencies: packet.result.dependencies,
          side: probe.side,
          wet: wet(packet.result, probe.at),
          water: packet.result.instances.filter((i) => i.classId === "water"),
        });
      }
      return reverse ? result.reverse() : result;
    }

    const before = await sample(map, false, 1);
    expect(before.every((p) => p.wet && p.water.length > 0)).toBe(true);
    const reversed = restore({ ...map, features: [...map.features].reverse() });
    expect(await sample(reversed, true, 2)).toEqual(before);
    const edited = await sample(omitWest, true, 3);
    expect(edited.filter((p) => p.side === "west").map((p) => p.wet)).toEqual([
      false,
      false,
    ]);
    // No golden hashes: read and compare the unaffected actual draws and accounting.
    expect(edited.filter((p) => p.side !== "west")).toEqual(
      before.filter((p) => p.side !== "west"),
    );
  } finally {
    vi.unstubAllGlobals();
  }
}, 25_000);
