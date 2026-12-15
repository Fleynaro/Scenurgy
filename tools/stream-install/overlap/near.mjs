import { openVectorGeneration } from "@scenurgy/generation-pack";
import { readPacket, packetBytes, buffers } from "../../apps/client/generation/packet.ts";
import { prepareChannels } from "../../apps/client/generation/channels.ts";
import { urbanExamples } from "../../apps/client/generation/urban-examples.ts";
import { fingerprint } from "./hash.mjs";
const { map } = urbanExamples.find((v) => v.name === "Hillside homes");
if (map.seed !== 909) throw Error("Wrong city");
const all = [];
for (const density of [0.2, 0.48, 0.84]) {
  const session = openVectorGeneration({ ...map, context: { ...map.context, density } });
  for (const [x, z] of [
    [-2, 0],
    [-1, 0],
    [0, 0],
    [0, -1],
    [1, -1],
    [0, 1],
  ]) {
    const stamp = { page: { x, z }, revision: 1, epoch: 1, lod: 0 };
    const start = performance.now();
    const hints = [];
    const result = await session.page(stamp, undefined, (page) => hints.push(page));
    if (
      hints.length > 1 ||
      hints.some((p) => !result.dependencies.some((t) => p.x === t.x && p.z === t.z))
    )
      throw Error("Unconfirmed owner");
    const elapsedMs = Math.round((performance.now() - start) * 100) / 100;
    const row = {
      hints,
      density,
      x,
      z,
      elapsedMs,
      issues: result.issues,
      objects: result.instances.length,
      fences: result.instances.filter((i) => i.classId === "fence").length,
    };
    try {
      const raw = readPacket({ stamp, result, elapsedMs }, stamp);
      const packet = structuredClone(raw);
      prepareChannels(packet);
      const received = readPacket(
        structuredClone(packet, { transfer: buffers(packet) }),
        stamp,
        "frame",
      );
      row.bytes = packetBytes(received);
      row.inventory = fingerprint({
        ...received.result,
        instances: received.result.instances.map((i) => fingerprint(i)),
      });
    } catch (error) {
      row.error = String(error);
    }
    row.rss = process.resourceUsage().maxRSS * 1024;
    all.push(row);
    console.error(
      density,
      x,
      z,
      row.objects,
      row.bytes,
      row.fences,
      elapsedMs,
      row.error ?? row.issues.length,
    );
  }
}
console.log(JSON.stringify(all, null, 2));
if (all.some((v) => v.error || v.issues.length || !v.objects)) process.exitCode = 2;
