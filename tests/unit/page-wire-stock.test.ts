import { MessageChannel } from "node:worker_threads";
import { parseLocalId } from "@scenurgy/contracts";
import { pageBounds } from "@scenurgy/generation-pack/authoring";
import type {
  Instance,
  PageResult,
  ProjectedMesh,
} from "@scenurgy/generation-pack";
import { expect, it } from "vitest";
import { shareWireStock } from "../../asset-packs/generation/core/wire-stock";
import {
  buffers,
  packetBytes,
  readPacket,
} from "../../apps/client/generation/packet";
import { prepareChannels } from "../../apps/client/generation/channels";
const page = { x: 0, z: 0 };
const stamp = { page, lod: 1 as const, epoch: 1, revision: 1 };
function triangle(room?: 1 | 2): ProjectedMesh {
  return {
    part: "stone",
    material: "stone",
    color: [0.4, 0.3, 0.2],
    detail: { kind: "grain", strength: 0.24 },
    positions: new Float32Array([0, 0, 0, 2, 0, 0, 0, 0, 2]),
    indices: new Uint16Array([0, 2, 1]),
    surfaces: [
      {
        firstIndex: 0,
        indexCount: 3,
        slot: parseLocalId("slab", "/slot"),
        part: "stone",
        ...(room !== undefined && { windowRoom: room }),
      },
    ],
  };
}
function item(id: string, mesh: ProjectedMesh, yard = "garden"): Instance {
  return {
    id,
    classId: "deck",
    providerId: "test.deck",
    yaw: 0,
    at: { x: 20, y: 0, z: 15 },
    meshes: [mesh],
    params: { yard, bays: 2, open: false },
  };
}
function packet(instances: readonly Instance[]) {
  const result: PageResult = {
    version: 1,
    page,
    bounds: pageBounds(page),
    instances,
    dependencies: [],
    issues: [],
  };
  return { stamp, result, elapsedMs: 0 };
}
it("shares only exactly equal readonly metadata, without rewriting provider templates", () => {
  const a = triangle(),
    b = triangle(),
    c = triangle(2);
  const source = packet([
    item("left", a),
    item("right", b),
    item("third", b),
    item("opaque", c, "entry"),
  ]);
  const before = structuredClone(source.result);
  const result = shareWireStock(source.result);
  expect(result).toEqual(before);
  const [left, right, third, opaque] = result.instances;
  expect(left?.meshes[0]?.surfaces).toBe(right?.meshes[0]?.surfaces);
  expect(opaque?.meshes[0]?.surfaces).not.toBe(left?.meshes[0]?.surfaces);
  expect(opaque?.meshes[0]?.surfaces?.[0]?.windowRoom).toBe(2);
  expect(left?.meshes[0]?.color).toBe(right?.meshes[0]?.color);
  expect(left?.meshes[0]?.detail).toBe(right?.meshes[0]?.detail);
  expect(left?.params).toBe(right?.params);
  expect(opaque?.params).not.toBe(left?.params);
  expect(left?.meshes[0]).not.toBe(right?.meshes[0]);
  expect(right?.meshes[0]).toBe(third?.meshes[0]);
  expect(right?.meshes[0]?.positions).toBe(b.positions);
  expect(left?.meshes[0]?.positions).not.toBe(right?.meshes[0]?.positions);
  expect(b.surfaces).not.toBe(a.surfaces);
  expect(b.color).not.toBe(a.color);
  expect(source.result).toEqual(before);
});
it("keeps packet values and exact transferable allocation on the far side of a port", async () => {
  const a = triangle(),
    b = triangle();
  const plain = packet([item("north", a), item("south", b)]);
  const baseline = readPacket(structuredClone(plain), stamp);
  const packed = structuredClone({
    ...plain,
    result: shareWireStock(plain.result),
  });
  prepareChannels(baseline);
  prepareChannels(packed);
  const outbound = readPacket(packed, stamp);
  expect(packetBytes(outbound)).toBeLessThan(
    packetBytes(readPacket(baseline, stamp)),
  );
  const transfer = buffers(outbound);
  expect(transfer.map((part) => part.byteLength)).toEqual(
    buffers(baseline).map((part) => part.byteLength),
  );
  const port = new MessageChannel();
  try {
    const received = new Promise<unknown>((resolve, reject) => {
      port.port2.once("message", resolve);
      port.port2.once("messageerror", reject);
    });
    port.port1.postMessage(outbound, transfer);
    expect(transfer.every((part) => part.byteLength === 0)).toBe(true);
    const after = readPacket(await received, stamp, "frame");
    expect(after).toEqual(baseline);
    const [first, second] = after.result.instances;
    expect(first?.meshes[0]?.surfaces).toBe(second?.meshes[0]?.surfaces);
    expect(first?.meshes[0]?.positions.buffer).not.toBe(
      second?.meshes[0]?.positions.buffer,
    );
    expect(a.positions.byteLength).toBe(36);
    expect(b.positions.byteLength).toBe(36);
  } finally {
    port.port1.close();
    port.port2.close();
  }
});
