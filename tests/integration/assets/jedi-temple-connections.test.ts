import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  composePoses,
  type AssetConstruction,
  type AttachmentPort,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import {
  baseFinish,
  buildModule,
  matchPassageEndpoint,
  passageAttachment,
  type Run,
  type Socket,
} from "@scenurgy/levels-pack";
import {
  buildBlueColonnade,
  buildTerminalColonnade,
  jediAnnexBuilders,
} from "@scenurgy/star-wars-pack/levels/jedi-temple/annex";
import { buildTempleHangar } from "@scenurgy/star-wars-pack/levels/jedi-temple/hangar";
import { templeCorridorBuilders } from "@scenurgy/star-wars-pack/levels/jedi-temple/corridors";
import {
  buildJediArchives,
  buildTempleProcessionalHall,
  buildTempleSkylightHall,
} from "@scenurgy/star-wars-pack/levels/jedi-temple/halls";
import {
  buildHighCouncilChamber,
  buildStarMapRotunda,
} from "@scenurgy/star-wars-pack/levels/jedi-temple/towers";

type Detail = 0 | 1 | 2;
interface Optics {
  readonly positions: Float32Array;
  readonly indices?: Uint32Array | Uint16Array | undefined;
}
interface Module {
  readonly sockets: readonly Socket[];
  readonly construction: AssetConstruction;
  readonly contact: Float32Array;
  readonly complete: readonly Optics[];
}
const variants: readonly (readonly [string, (lod: Detail) => Module | Promise<Module>])[] = [
  ...templeCorridorBuilders.map((b) => [b.id, (lod: Detail) => b.build(lod)] as const),
  ...jediAnnexBuilders.map((b) => [b.id, (lod: Detail) => b.build(lod)] as const),
  ["Jedi Temple Hangar", buildTempleHangar],
  ["Jedi Archives", buildJediArchives],
  ["Skylight Hall", buildTempleSkylightHall],
  ["Processional Hall", buildTempleProcessionalHall],
  ["High Council Chamber", buildHighCouncilChamber],
  ["Star Map Rotunda", buildStarMapRotunda],
];

/** Resolve the advertised mouth from the SDK hierarchy rather than assuming root-local poses. */
function absolutePort(c: AssetConstruction, port: AttachmentPort): AttachmentPort {
  const seen = new Set<string>();
  function frame(id: string): LocalPose {
    const part = c.parts.find((candidate) => candidate.id === id);
    if (!part || seen.has(id)) throw Error("Invalid passage owner frame: " + id);
    seen.add(id);
    return part.parent === undefined ? part.pose : composePoses(frame(part.parent), part.pose);
  }
  return { ...port, pose: composePoses(frame(port.part), port.pose) };
}

/** A pedestrian datum needs support on an actual horizontal collision triangle. */
function hasFloorContact(contact: Float32Array, [x, y, z]: Vec3): boolean {
  const epsilon = 1e-4;
  for (let i = 0; i + 8 < contact.length; i += 9) {
    const ax = contact[i] ?? NaN,
      az = contact[i + 2] ?? NaN;
    if ([1, 4, 7].some((j) => Math.abs((contact[i + j] ?? NaN) - y) > epsilon)) continue;
    const ux = (contact[i + 3] ?? NaN) - ax,
      uz = (contact[i + 5] ?? NaN) - az;
    const vx = (contact[i + 6] ?? NaN) - ax,
      vz = (contact[i + 8] ?? NaN) - az;
    const det = ux * vz - uz * vx;
    if (Math.abs(det) < 1e-10) continue;
    const a = ((x - ax) * vz - (z - az) * vx) / det;
    const b = (ux * (z - az) - uz * (x - ax)) / det;
    if (a >= -epsilon && b >= -epsilon && a + b <= 1 + epsilon) return true;
  }
  return false;
}

/** Resolve points in a socket's horizontal tangent plane, using the measured finished floor. */
function probe(socket: Socket, normal: number, lateral: number, up = 0): Vec3 {
  const c = Math.cos(socket.yaw),
    s = Math.sin(socket.yaw);
  return [
    socket.at[0] + c * normal - s * lateral,
    socket.at[1] + up,
    socket.at[2] + s * normal + c * lateral,
  ];
}

/** Raycast along the same short seam segment in both independently published representations.
 * Testing the opening against triangles avoids trusting a declared port, or missing a hidden cap. */
function obstructs(stream: Optics, socket: Socket): boolean {
  const { positions, indices } = stream;
  const c = Math.cos(socket.yaw),
    s = Math.sin(socket.yaw);
  const project = (index: number) => {
    const x = (positions[3 * index] ?? NaN) - socket.at[0],
      y = (positions[3 * index + 1] ?? NaN) - socket.at[1],
      z = (positions[3 * index + 2] ?? NaN) - socket.at[2];
    return [-s * x + c * z, y, c * x + s * z] as const;
  };
  // Sample both jambs, both quarter-widths, and five heights, without hitting exact framing edges.
  const column = [-0.42, -0.22, 0, 0.22, 0.42].map((x) => x * socket.width);
  const row = [0.12, 0.29, 0.46, 0.63, 0.8].map((y) => y * socket.height);
  const reach = 0.11;
  for (let i = 0; i < (indices?.length ?? positions.length / 3); i += 3) {
    const a = project(indices?.[i] ?? i),
      b = project(indices?.[i + 1] ?? i + 1),
      d = project(indices?.[i + 2] ?? i + 2);
    if (Math.min(a[2], b[2], d[2]) > reach || Math.max(a[2], b[2], d[2]) < -reach) continue;
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      vx = d[0] - a[0],
      vy = d[1] - a[1];
    const det = ux * vy - uy * vx;
    if (Math.abs(det) < 1e-10) continue;
    for (const x of column)
      for (const y of row) {
        const r = ((x - a[0]) * vy - (y - a[1]) * vx) / det;
        const t = ((y - a[1]) * ux - (x - a[0]) * uy) / det;
        if (r < -1e-7 || t < -1e-7 || r + t > 1 + 1e-7) continue;
        const distance = a[2] + (b[2] - a[2]) * r + (d[2] - a[2]) * t;
        if (Math.abs(distance) <= reach) return true;
      }
  }
  return false;
}

/** Build a standalone segment in the standard Levels compiler.
 * It bends nowhere, touches the wanted face exactly, and stretches nowhere to disguise a mismatch. */
function outgoing(socket: Socket): Run {
  return {
    id: "temple-audit",
    from: "temple",
    to: "test-landing",
    a: socket,
    b: { ...socket, yaw: socket.yaw + Math.PI, at: probe(socket, 5, 0) },
    turn: 0,
    length: 5,
    steps: 0,
    finish: baseFinish,
    door: "none",
    open: true,
  };
}

for (const [name, build] of variants) {
  it(
    name + " fits a standard Levels passage at each LOD",
    async () => {
      let before: readonly Socket[] | undefined;
      const contacts = new Set<string>();
      for (const lod of [0, 1, 2] as const) {
        const model = await build(lod);
        expect(model.sockets.length).toBeGreaterThan(0);
        const primary = model.sockets.find(
          (s) => s.profile === "square" && s.width === 2.4 && s.height === 2.8 && s.at[1] === 0,
        );
        if (!primary) throw Error("No standard doorway on finished ground floor: " + name);
        expect(model.sockets).toEqual(before ?? model.sockets);
        before = model.sockets;
        contacts.add(createHash("sha256").update(model.contact).digest("hex"));
        for (const socket of model.sockets) {
          const ports = model.construction.attachments
            .filter((p) => p.contract === "levels:Passage")
            .map((p) => absolutePort(model.construction, p))
            .filter(
              (p) => Math.hypot(...p.pose.position.map((n, i) => n - (socket.at[i] ?? NaN))) < 1e-4,
            );
          expect(ports).toHaveLength(1);
          const room = ports[0];
          if (!room) throw Error("Missing passage: " + name);
          if (socket.profile === "square") {
            expect(obstructs({ positions: model.contact }, socket)).toBe(false);
            expect(model.complete.some((mesh) => obstructs(mesh, socket))).toBe(false);
          }
          for (const f of [-0.32, 0, 0.32])
            expect(hasFloorContact(model.contact, probe(socket, -0.08, socket.width * f))).toBe(
              true,
            );
          const run = outgoing(socket);
          expect(matchPassageEndpoint(socket, run)).toBe(0);
          expect(() =>
            matchPassageEndpoint({ ...socket, height: socket.height + 0.01 }, run),
          ).toThrow();
          const segment = await buildModule(run, 407, lod);
          const mate = segment.construction.attachments[0];
          if (!mate) throw Error("Missing Levels adapter flange");
          const desired = passageAttachment(room.part, room.id, socket);
          expect(room.contract).toBe(mate.contract);
          expect(room.version).toBe(mate.version);
          expect(mate.pose.position).toEqual(socket.at);
          const dot = (p: typeof mate.pose.rotation, q: typeof mate.pose.rotation) =>
            p.reduce((sum, n, i) => sum + n * (q[i] ?? 0), 0);
          expect(Math.abs(dot(room.pose.rotation, desired.pose.rotation))).toBeCloseTo(1, 8);
          expect(dot(room.pose.rotation, mate.pose.rotation)).toBeCloseTo(0, 8);
          for (const f of [-0.32, 0, 0.32])
            expect(hasFloorContact(segment.contact, probe(socket, 0.08, socket.width * f))).toBe(
              true,
            );
        }
      }
      expect(contacts.size).toBe(1);
    },
    30_000,
  );
}

it("does not mistake a plausible attachment pose for clearance", () => {
  const aperture: Socket = {
    at: [11, 3, -4],
    yaw: Math.PI / 5,
    width: 2.4,
    height: 2.8,
    profile: "square",
    via: "test-obstruction",
  };
  // A detached panel has no place in the room graph. The independent triangle
  // inspector must still see it when it crosses the rotated elevated opening.
  const plate = (distance: number) => {
    const a = probe(aperture, distance, -1.15, 0.05);
    const b = probe(aperture, distance, 1.15, 0.05);
    const c = probe(aperture, distance, -1.15, 2.72);
    const d = probe(aperture, distance, 1.15, 2.72);
    return new Float32Array([...a, ...b, ...c, ...c, ...b, ...d]);
  };
  const geometry = plate(0.03);
  expect(obstructs({ positions: geometry }, aperture)).toBe(true);
  expect(
    obstructs({ positions: geometry, indices: new Uint16Array([0, 1, 2, 3, 4, 5]) }, aperture),
  ).toBe(true);
  expect(obstructs({ positions: plate(0.2) }, aperture)).toBe(false);
});

it("mates a room directly to an elevated stair exit without flattening its floor", async () => {
  const stair = templeCorridorBuilders.find((b) => b.id === "jedi-temple-processional-stair");
  if (!stair) throw Error("Missing processional stair");
  // Mix LODs to show the connection is not contingent on either render geometry.
  const [stairs, council] = await Promise.all([stair.build(2), buildHighCouncilChamber(0)]);
  const upper = stairs.sockets.find((socket) => socket.at[1] > 1);
  const lower = council.sockets[0];
  if (!upper) throw Error("Missing upper landing or council entry");
  const turn = upper.yaw + Math.PI - lower.yaw;
  const c = Math.cos(turn),
    s = Math.sin(turn);
  const target = ([x, y, z]: Vec3): Vec3 => {
    const dx = x - lower.at[0],
      dz = z - lower.at[2];
    return [
      upper.at[0] + c * dx - s * dz,
      upper.at[1] + y - lower.at[1],
      upper.at[2] + s * dx + c * dz,
    ];
  };
  const transformed: Socket = {
    ...lower,
    at: target(lower.at),
    yaw: lower.yaw + turn,
  };
  const towards = outgoing(upper);
  expect(transformed.at).toEqual(upper.at);
  expect(() => matchPassageEndpoint(transformed, towards)).toThrow();
  expect(matchPassageEndpoint({ ...transformed, yaw: transformed.yaw + Math.PI }, towards)).toBe(0);
  const output = new Float32Array(council.contact.length);
  for (let i = 0; i < output.length; i += 3) {
    output.set(
      target([
        council.contact[i] ?? NaN,
        council.contact[i + 1] ?? NaN,
        council.contact[i + 2] ?? NaN,
      ]),
      i,
    );
  }
  expect(hasFloorContact(output, probe(upper, 0.08, 0))).toBe(true);
  expect(hasFloorContact(stairs.contact, probe(upper, -0.08, 0))).toBe(true);
  expect(obstructs({ positions: output }, upper)).toBe(false);
});

it.each([
  { build: buildTerminalColonnade, turn: 1 as const },
  { build: buildBlueColonnade, turn: -1 as const },
])(
  "connects the turned Annex exit directly to the occupied hangar ($turn)",
  async ({ build, turn }) => {
    for (const lod of [0, 1, 2] as const) {
      // Swap terminal/hangar tiers. The rigid join may not rely on a matching render LOD.
      const [corridor, hangar] = await Promise.all([
        build(lod, { turn }),
        buildTempleHangar(lod === 0 ? 2 : 0),
      ]);
      const a = corridor.sockets.find((socket) => socket.via === "back");
      const b = hangar.sockets[0];
      if (!a || !b) throw Error("Missing new Temple passage");
      expect(Math.abs(Math.cos(a.yaw))).toBeCloseTo(1, 8);
      expect(Math.abs(Math.sin(b.yaw))).toBeCloseTo(1, 8);
      expect([a.width, a.height, a.profile]).toEqual([b.width, b.height, b.profile]);
      const yaw = a.yaw + Math.PI - b.yaw;
      const c = Math.cos(yaw),
        s = Math.sin(yaw);
      // Translate the already-built neighbour to the same floor datum;
      // neither generator knows or stretches to accommodate its partner.
      const move = (p: Float32Array) => {
        const out = new Float32Array(p.length);
        for (let i = 0; i < p.length; i += 3) {
          const x = (p[i] ?? NaN) - b.at[0],
            y = (p[i + 1] ?? NaN) - b.at[1],
            z = (p[i + 2] ?? NaN) - b.at[2];
          out.set([a.at[0] + x * c - z * s, a.at[1] + y, a.at[2] + x * s + z * c], i);
        }
        return out;
      };
      const after = move(hangar.contact);
      for (const d of [-0.32, 0, 0.32]) {
        expect(hasFloorContact(corridor.contact, probe(a, -0.08, a.width * d))).toBe(true);
        expect(hasFloorContact(after, probe(a, 0.08, a.width * d))).toBe(true);
      }
      expect(obstructs({ positions: corridor.contact }, a)).toBe(false);
      expect(obstructs({ positions: after }, a)).toBe(false);
      expect(corridor.complete.some((mesh) => obstructs(mesh, a))).toBe(false);
      expect(
        hangar.complete.some((mesh) => obstructs({ ...mesh, positions: move(mesh.positions) }, a)),
      ).toBe(false);
    }
  },
  30_000,
);
