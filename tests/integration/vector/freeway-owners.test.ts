import { expect, it } from "vitest";
import { openVectorGeneration, pageBounds, LIMITS } from "@scenurgy/generation-pack";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { prepareChannels } from "../../../apps/client/generation/channels";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";

it("opens the freeway's full owner ring without a crossing district", async () => {
  const map = urbanExamples.find((example) => example.map.seed === 1169)?.map;
  if (!map) throw Error("Missing freeway example");
  const run = openVectorGeneration(map);
  const page = { x: 1, z: -1 };
  const center = await run.page({ page, lod: 0 });
  expect(center.issues).toEqual([]);
  // These are the same cropped dependencies requested by the single-page
  // editor. The centre itself misses Fabrication's bounds and used to pass.
  const crop = pageBounds(page);
  expect(center.dependencies).toEqual(
    expect.arrayContaining([
      { x: 2, z: -2 },
      { x: 2, z: -1 },
    ]),
  );
  let charged = 0;
  for (const owner of center.dependencies) {
    const result = await run.page({ page: owner, lod: 0, crop });
    expect(result.issues, JSON.stringify(owner)).toEqual([]);
    const stamp = { page: owner, revision: 1, epoch: 1, lod: 0 as const };
    const packet = structuredClone(readPacket({ stamp, result, elapsedMs: 0 }, stamp));
    prepareChannels(packet);
    const bytes = packetBytes(packet);
    expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
    charged += bytes;
    if (owner.x === 2) expect(result.instances.length).toBeGreaterThan(0);
  }
  expect(charged).toBeLessThan(LIMITS.residentBytes);
}, 60000);
