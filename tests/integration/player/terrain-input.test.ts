import { describe, expect, it } from "vitest";
import {
  authorTerrainRequest,
  reviewTerrainRequest,
} from "../../../apps/client/player/terrain-request";
import { createTerrainRegion } from "../../../apps/client/terrain/terrain-region";

const identity = "12345678-0000-4000-8000-0123456789ab";
const form = { seed: "41017", relief: "1.5", unit: "m" };

describe("authoritative player terrain inputs", () => {
  it("normalizes typed lengths and direct JSON identically and commits the reviewed hash", async () => {
    const request = await authorTerrainRequest(form, identity);
    for (const [relief, unit] of [
      ["150", "cm"],
      ["1500", "mm"],
    ] as const) {
      expect((await authorTerrainRequest({ ...form, relief, unit }, identity)).hash).toBe(
        request.hash,
      );
    }
    // Raw JSON may use the exact numeric shorthand without changing admission, but still
    // needs the same locked authority and is passed byte-for-byte into the coordinator.
    const raw = request.command.replace('"seed":"41017"', '"seed":41017');
    const accepted = await reviewTerrainRequest(request, raw);
    expect(accepted.hash).toBe(request.hash);
    const output = await createTerrainRegion(request.seed, undefined, {
      identity: request.identity,
      command: accepted.command,
    });
    expect(output.journal.head()).toMatchObject({ revision: 1, seed: "41017", commandCursor: 1 });
    expect(output.journal.commandReceipts(undefined, 2)[0]).toMatchObject({
      kind: "Committed",
      outcome: { hash: request.hash },
    });
  });

  it("preserves duplicate keys and refuses JSON that alters host authority", async () => {
    const request = await authorTerrainRequest(form, identity);
    for (const [wire, path] of [
      [request.command.replace('"seed":"41017"', '"seed":41018'), "/seed"],
      [request.command.replace(request.identity.world, "other:world"), "/world"],
      [request.command.replace("terrain:surface", "other:surface"), "/scope/frame"],
    ] as const)
      await expect(reviewTerrainRequest(request, wire)).rejects.toMatchObject({ path });
    const duplicate = request.command.replace('"seed":"41017"', '"seed":41017,"seed":41017');
    await expect(reviewTerrainRequest(request, duplicate)).rejects.toThrow(/duplicate/i);
  });
});
