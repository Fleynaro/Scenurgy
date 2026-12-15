import { expect, it } from "vitest";
import { openVectorGeneration } from "@scenurgy/generation-pack";
import { LIMITS } from "@scenurgy/generation-pack/authoring";
import { buffers, packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { prepareChannels } from "../../../apps/client/generation/channels";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";

it("keeps distinct Hillside Homes triangles alive after crossing a worker boundary", async () => {
  const sample = urbanExamples.find((e) => e.name === "Hillside homes")?.map;
  if (!sample) throw Error("Missing hillside example");
  const stamp = { page: { x: 0, z: 0 }, epoch: 1, revision: 1, lod: 0 as const };
  const source = {
    ...sample,
    seed: 48017,
    context: { ...sample.context, density: 0.48, urbanDetail: 1, snow: 0 },
  };
  const result = await openVectorGeneration(source).page({ page: stamp.page, lod: stamp.lod });
  expect(result.issues).toEqual([]);
  // Match generation.worker.ts. The send clone, not a pinned provider,
  // owns the transferred storage and the extra alpha metadata.
  const raw = readPacket({ stamp, result, elapsedMs: 0 }, stamp);
  const packet = structuredClone(raw);
  prepareChannels(packet);
  const cost = packetBytes(packet);
  expect(cost).toBeLessThan(LIMITS.pageBytes - 256 * 1024);
  const transfer = buffers(packet);
  const spans = (p: typeof packet) =>
    p.result.instances.flatMap((i) =>
      i.meshes.flatMap((m) =>
        [m.indices, m.normals].flatMap((a) =>
          a && a.byteLength < a.buffer.byteLength
            ? [[a.constructor.name, a.length, a.byteLength, a.buffer.byteLength]]
            : [],
        ),
      ),
    );
  const before = spans(packet);
  expect(before.length).toBeGreaterThan(0);
  const received = readPacket(structuredClone(packet, { transfer }), stamp);
  expect(transfer.every((b) => b.byteLength === 0)).toBe(true);
  expect(spans(received)).toEqual(before);
  expect(spans(raw)).toEqual(before);
  expect(packetBytes(received)).toBe(cost);
}, 30_000);
