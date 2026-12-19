import { describe, expect, it } from "vitest";
import type { ProjectedMesh } from "@scenurgy/generation-pack";
import { LIMITS, pageBounds } from "@scenurgy/generation-pack/authoring";
import {
  buffers,
  packetBytes,
  readPacket,
  type Packet,
  type Stamp,
} from "../../../apps/client/generation/packet";

const stamp: Stamp = { revision: 42, epoch: 319, lod: 1, page: { x: -2, z: 0 } };

function sample(overrides: Partial<ProjectedMesh> = {}) {
  // Deliberately interleave storage: two instances, two material draws and a
  // background can share positions, indexed ranges, texels and UV buffers.
  const store = new ArrayBuffer(120);
  const positions = new Float32Array(store, 0, 9);
  positions.set([0, 0, 0, 2, 0, 0, 0, 0, 2]);
  const indices = new Uint16Array(store, 36, 3);
  indices.set([0, 2, 1]);
  const mesh: ProjectedMesh = {
    part: "top",
    material: "limestone",
    color: [0.5, 0.6, 0.7],
    positions,
    indices,
    surfaceMap: {
      width: 2,
      height: 2,
      rgba: new Uint8Array(store, 44, 16),
      uv: new Float32Array(store, 60, 6),
    },
    ...overrides,
  };
  const instance = {
    id: "one",
    classId: "deck",
    providerId: "tested.deck",
    at: { x: -188, y: 1, z: 8 },
    yaw: 0,
    meshes: [mesh, { ...mesh, part: "trim" }],
  };
  const packet: Packet = {
    stamp,
    elapsedMs: 1,
    result: {
      version: 1,
      page: stamp.page,
      bounds: pageBounds(stamp.page),
      issues: [],
      instances: [instance, { ...instance, id: "two" }],
      dependencies: [{ x: -1, z: 0 }],
    },
    sky: { sun: { x: 0, y: 1, z: 0 }, intensity: 1, color: [0.5, 0.6, 0.9], stars: [mesh] },
  };
  return { packet, store, instance };
}

describe("Vector Worker admission and storage", () => {
  it("transfers each backing store once and rechecks the clone before a frame", () => {
    const { packet, store } = sample();
    const ready = readPacket(packet, stamp);
    const charge = packetBytes(ready);
    expect(charge).toBeGreaterThan(store.byteLength);
    const transfer = buffers(ready);
    expect(transfer).toEqual([store]);
    const clone = structuredClone(ready, { transfer });
    expect(store.byteLength).toBe(0);
    expect(packetBytes(readPacket(clone, stamp, "frame"))).toBe(charge);
    expect(buffers(clone)).toHaveLength(1);
    expect(() => readPacket(packet, stamp)).toThrow(/buffer/u);
  });

  it("preserves authored sandbox contact on one instance, rejecting unknown responses", () => {
    const { packet } = sample();
    Object.assign(packet.result.instances[0] ?? {}, { contact: { kind: "breakaway", speed: 7 } });
    const wire = readPacket(structuredClone(packet), stamp, "frame");
    expect(wire.result.instances[0]?.contact).toEqual({ kind: "breakaway", speed: 7 });
    expect(wire.result.instances[1]?.contact).toBeUndefined();
    for (const contact of [
      { kind: "breakaway", speed: -7 },
      { kind: "breakaway", speed: 700 },
      { kind: "combine", speed: 7 },
      { kind: "breakaway", speed: 7, host: "unknown" },
    ]) {
      Object.assign(packet.result.instances[0] ?? {}, { contact });
      expect(() => readPacket(packet, stamp, "frame")).toThrow(/instance/u);
    }
  });

  it("carries an optional coherent parking receipt without changing builder parameters", () => {
    const { packet } = sample();
    const parking = { estimatedDwellings: 60, targetSpaces: 26, capacity: 10, placed: 10,
      unmet: 16, confidence: "native", unknownBuildings: 0 } as const;
    Object.assign(packet.result.instances[0] ?? {}, { parking, params: { width: 11.4 } });
    const job=readPacket(structuredClone(packet),stamp,"frame");
    expect(job.result.instances[0]?.params).toEqual({width:11.4});
    expect(job.result.instances[0]?.parking).toEqual(parking);
    expect(job.result.instances[1]?.parking).toBeUndefined();
    for(const bad of [{...parking,placed:11},{...parking,unmet:15},{...parking,capacity:10.1},{...parking,confidence:"exact"}]){
      Object.assign(packet.result.instances[0] ?? {}, { parking: bad });
      expect(()=>readPacket(structuredClone(packet),stamp,"frame")).toThrow(/instance/u);
    }
  });

  it("keeps bounded finish contrast through cloning but rejects malformed and orphan values", () => {
    for (const stockStrength of [0, 0.37, 1]) {
      const { packet } = sample({ stock: "timber", stockStrength });
      expect(
        readPacket(structuredClone(packet), stamp).result.instances[0]?.meshes[0]?.stockStrength,
      ).toBe(stockStrength);
    }
    // The transport rejects null and non-finite values before a material
    // is interpreted. Ordinary wire data must still pass the stock gate.
    for (const [stockStrength, reason] of [
      [null, /not portable data/u],
      [NaN, /non-finite scalar/u],
      [Infinity, /non-finite scalar/u],
      ["0.5", /material stock/u],
      [-0.01, /material stock/u],
      [1.01, /material stock/u],
    ] as const) {
      const { packet } = sample({ stock: "polymer" });
      Object.assign(packet.result.instances[0]?.meshes[0] ?? {}, { stockStrength });
      expect(() => readPacket(packet, stamp)).toThrow(reason);
    }
    expect(() => readPacket(sample({ stockStrength: 0.25 }).packet, stamp)).toThrow(
      /material stock/u,
    );
  });

  it("retains a known finish alongside a parent texture, but rejects arbitrary shader names", () => {
    const { packet } = sample({ stock: "metal" });
    expect(readPacket(structuredClone(packet), stamp).result.instances[0]?.meshes[0]?.stock).toBe(
      "metal",
    );
    for (const id of [0, -1, 1.5, 0x1000000]) {
      const { packet: bad } = sample();
      Object.assign(bad.result.instances[0]?.meshes[0] ?? {}, {
        stock: "glass",
        surfaces: [{ firstIndex: 0, indexCount: 6, part: "pane", slot: "pane", windowOpening: id }],
        indices: new Uint16Array([0, 2, 1, 0, 1, 2]),
      });
      expect(() => readPacket(bad, stamp)).toThrow(/surface ownership/u);
    }
    for (const stock of ["__proto__", "metal()", 1, ["clay"]]) {
      const { packet: bad } = sample();
      Object.assign(bad.result.instances[0]?.meshes[0] ?? {}, { stock });
      expect(() => readPacket(bad, stamp)).toThrow(/material stock/u);
    }
  });

  it("preserves approved window room uses and rejects unbound or invalid hints", () => {
    // A residential privacy covering is a presentation use of an existing
    // opening, not permission to invent an opening or exceed the room range.
    for (const [label, windowOpening, windowRoom, admitted] of [
      ["stair landing", 12, 8, true],
      ["dining", 12, 9, true],
      ["counter service", 12, 10, true],
      ["residential with privacy covering", 12, 11, true],
      ["ordinary residence without an opening", undefined, 1, false],
      ["privacy covering without an opening", undefined, 11, false],
      ["below the documented range", 12, 0, false],
      ["above the documented range", 12, 12, false],
      ["not a whole room code", 12, 1.5, false],
    ] as const) {
      const { packet } = sample();
      const pane = {
        firstIndex: 0,
        indexCount: 6,
        part: "pane",
        slot: "pane",
        windowOpening,
        windowRoom,
      };
      Object.assign(packet.result.instances[0]?.meshes[0] ?? {}, {
        stock: "glass",
        surfaces: [pane],
        indices: new Uint16Array([0, 2, 1, 0, 1, 2]),
      });
      for (const scan of ["full", "frame"] as const) {
        const clone = structuredClone(packet);
        if (admitted) {
          expect(readPacket(clone, stamp, scan).result.instances[0]?.meshes[0]?.surfaces?.[0],
            label).toEqual(pane);
        } else {
          expect(() => readPacket(clone, stamp, scan), label).toThrow(/surface ownership/u);
        }
      }
    }
  });

  it("transfers width denominators and rejects invalid trapezoidal charts before upload", () => {
    const surfaceMap = {
      width: 1,
      height: 1,
      rgba: new Uint8Array(4),
      uv: new Float32Array(6),
      repeatV: true as const,
    };
    const courseWidth = new Float32Array([1, 1, 0.64]);
    const { packet } = sample({ courseWidth, surfaceMap: structuredClone(surfaceMap) });
    const transfer = buffers(readPacket(packet, stamp));
    expect(transfer.filter((a) => a === courseWidth.buffer)).toHaveLength(1);
    const clone = structuredClone(packet, { transfer });
    expect(
      readPacket(clone, stamp, "frame").result.instances[0]?.meshes[0]?.courseWidth?.[2],
    ).toBeCloseTo(0.64);
    for (const span of [0, -1, Infinity, NaN, 30]) {
      const broken = sample({ courseWidth: new Float32Array([1, span, 1]), surfaceMap });
      expect(() => readPacket(broken.packet, stamp)).toThrow(/course widths/u);
    }
    expect(() =>
      readPacket(sample({ courseWidth: new Float32Array(2), surfaceMap }).packet, stamp, "frame"),
    ).toThrow(/stream length/u);
    expect(() =>
      readPacket(sample({ courseWidth: new Float32Array([1, 1, 1]) }).packet, stamp, "frame"),
    ).toThrow(/course widths/u);
  });

  it("requires one pair of facade schedules and one glass pigment per projected vertex", () => {
    const surfaceMap = {
      width: 1,
      height: 1,
      rgba: new Uint8Array(4),
      uv: new Float32Array(6),
      repeatV: true as const,
    };
    const courseWidth = new Float32Array([1, 1, 1]);
    const courseProfile = new Float32Array(9).fill(0x8033cc);
    const packet = sample({ surfaceMap, courseWidth, courseProfile }).packet;
    expect(buffers(readPacket(packet, stamp))).toContain(courseProfile.buffer);
    for (const n of [0x1000000, -1, 0.5, NaN]) {
      const broken = new Float32Array(courseProfile);
      broken[1] = n;
      expect(() =>
        readPacket(sample({ surfaceMap, courseWidth, courseProfile: broken }).packet, stamp),
      ).toThrow(/course profile/u);
    }
    expect(() =>
      readPacket(
        sample({ surfaceMap, courseWidth, courseProfile: new Float32Array(8) }).packet,
        stamp,
        "frame",
      ),
    ).toThrow(/stream length/u);
    expect(() => readPacket(sample({ surfaceMap, courseProfile }).packet, stamp, "frame")).toThrow(
      /course profile/u,
    );
  });
  it("bounds the allocation, not the visible view", () => {
    const tooLarge = new Float32Array(new ArrayBuffer(LIMITS.pageBytes + 4), 0, 9);
    const { packet } = sample({ positions: tooLarge });
    expect(() => readPacket(packet, stamp)).toThrow(/byte budget/u);
  });

  it("fences revision, request epoch, page and LOD independently", () => {
    const { packet } = sample();
    for (const changed of [{ revision: 43 }, { epoch: 0 }, { lod: 2 }, { page: { x: 0, z: -2 } }]) {
      expect(() =>
        readPacket({ ...packet, stamp: { ...stamp, ...changed } }, stamp, "frame"),
      ).toThrow(/stale/u);
    }
    expect(() =>
      readPacket({ ...packet, result: { ...packet.result, page: { x: 0, z: 0 } } }, stamp),
    ).toThrow(/envelope/u);
  });

  it("does not admit duplicate IDs or recursive demands even on the fast host path", () => {
    const { packet, instance } = sample();
    for (const broken of [
      { instances: [instance, instance] },
      { dependencies: [stamp.page] },
      {
        dependencies: [
          { x: 7, z: 0 },
          { x: 7, z: 0 },
        ],
      },
      { instances: [{ ...instance, meshes: [] }] },
      { instances: [{ ...instance, yaw: NaN }] },
    ]) {
      expect(() =>
        readPacket({ ...packet, result: { ...packet.result, ...broken } }, stamp, "frame"),
      ).toThrow();
    }
  });

  it("rejects malformed triangles and bad map coordinates before sending any draw", () => {
    const invalidMeshes: Partial<ProjectedMesh>[] = [
      { indices: new Uint32Array([0, 1, 3]) },
      { indices: new Uint16Array([0, 1]) },
      { normals: new Float32Array(6) },
      { colors: new Float32Array(12).fill(NaN) },
      { positions: new Float32Array(9).fill(-Infinity) },
      {
        surfaceMap: {
          width: 1,
          height: 1,
          rgba: new Uint8Array(4),
          uv: new Float32Array(6).fill(2),
        },
      },
    ];
    for (const broken of invalidMeshes) {
      expect(() => readPacket(sample(broken).packet, stamp)).toThrow();
    }
  });
});
