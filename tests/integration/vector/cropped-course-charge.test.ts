import { createHash } from "node:crypto";
import { expect, it, vi } from "vitest";
import { openVectorGeneration } from "@scenurgy/generation-pack";
import type { Instance, Lod, PageResult } from "@scenurgy/generation-pack";
import { pageBounds } from "@scenurgy/generation-pack/authoring";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";
import { prepareChannels } from "../../../apps/client/generation/channels";
import { buffers, packetBytes, readPacket } from "../../../apps/client/generation/packet";
import type { Stamp } from "../../../apps/client/generation/packet";
import { intersects } from "../../../apps/client/generation/window";

const sharing = vi.hoisted(() => ({ enabled: true, calls: 0 }));
vi.mock("../../../asset-packs/generation/urban/courses-share", async (original) => {
  const { shareCourses } =
    await original<typeof import("../../../asset-packs/generation/urban/courses-share")>();
  return {
    shareCourses(instances: readonly Instance[]) {
      sharing.calls++;
      return sharing.enabled ? shareCourses(instances) : instances;
    },
  };
});
const { shareCourses } = await vi.importActual<
  typeof import("../../../asset-packs/generation/urban/courses-share")
>("../../../asset-packs/generation/urban/courses-share");

function send(result: PageResult, stamp: Stamp) {
  const wire = structuredClone(readPacket({ stamp, result, elapsedMs: 0 }, stamp));
  prepareChannels(wire);
  const transfer = buffers(wire);
  const backing = transfer.reduce((sum, buffer) => sum + buffer.byteLength, 0);
  const packet = readPacket(structuredClone(wire, { transfer }), stamp, "frame");
  expect(transfer.every((buffer) => buffer.byteLength === 0)).toBe(true);
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify(packet.result, (_key: string, value: unknown) =>
        ArrayBuffer.isView(value)
          ? [
              value.constructor.name,
              createHash("sha256")
                .update(new Uint8Array(value.buffer, value.byteOffset, value.byteLength))
                .digest("hex"),
            ]
          : value,
      ),
    )
    .digest("hex");
  return { bytes: packetBytes(packet), backing, fingerprint };
}

it("shows how a cropped prefix can retain its discarded owner's larger backing allocation", () => {
  const plot = (id: string, x: number, count: number): Instance => ({
    id,
    classId: "house",
    providerId: "fixture",
    at: { x, y: 0, z: 0 },
    yaw: 0,
    meshes: [
      {
        part: "panel",
        material: "paint",
        color: [0.5, 0.5, 0.5],
        indices: Uint16Array.from({ length: count }, (_, i) => i % 3),
        positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1]),
        surfaces: [{ firstIndex: 0, indexCount: count, part: "panel", slot: "paint" }],
      },
    ],
  });
  const stamp = { page: { x: 0, z: 0 }, revision: 1, epoch: 1, lod: 1 as const };
  const bounds = pageBounds(stamp.page);
  const crop = { min: { x: 1, z: 0 }, max: { x: 4, z: 3 } };
  const input = [plot("large-away", 12, 384), plot("small-kept", 2, 192)];
  const packet = (instances: readonly Instance[]) =>
    send(
      {
        page: stamp.page,
        bounds,
        version: 1,
        instances: instances.filter((i) => intersects(i, crop)),
        dependencies: [],
        issues: [],
      },
      stamp,
    );
  const left = packet(input);
  const aliased = shareCourses(input);
  expect(aliased[1]?.meshes[0]?.indices.buffer).toBe(input[0]?.meshes[0]?.indices.buffer);
  const right = packet(aliased);
  expect(right.fingerprint).toBe(left.fingerprint);
  expect(right.backing - left.backing).toBe(384);
  expect(right.bytes - left.bytes).toBe(384);
});

it.runIf(process.env.SCENURGY_URBAN_QA === "1")(
  "charges the same backing bytes without aliasing kept Hillside Near/Mid owner crops",
  async () => {
    const map = urbanExamples.find((e) => e.name === "Hillside homes")?.map;
    if (!map) throw Error("Missing hillside example");
    const page = { x: 0, z: 0 };
    const crop = pageBounds({ x: -1, z: 0 });
    async function sample(lod: Lod, enable: boolean) {
      sharing.enabled = enable;
      const stamp = { page, lod, revision: 1, epoch: 1 };
      const raw = await openVectorGeneration(map).page({ page, lod, crop });
      expect(raw.issues).toEqual([]);
      const instances = raw.instances.filter((i) => intersects(i, crop));
      expect(instances.length).toBeGreaterThan(0);
      return send({ ...raw, instances, dependencies: [] }, stamp);
    }
    try {
      for (const lod of [0, 1] as const) {
        sharing.calls = 0;
        const stock = await sample(lod, true);
        const unaliased = await sample(lod, false);
        expect(stock).toEqual(unaliased);
        expect(sharing.calls).toBe(0);
      }
    } finally {
      sharing.enabled = true;
    }
  },
  60_000,
);
