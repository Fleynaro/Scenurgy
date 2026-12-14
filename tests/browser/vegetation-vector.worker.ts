// This is a test entry, not a second game compute pool. A real browser module worker imports the
// public pack and contracts, so the byte order, crypto.subtle digest, integer and wire paths run
// in their actual browser realm. The independent expected vector lives on the Playwright side.
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { VegetationDistribution } from "@scenurgy/nature-pack";

async function generateReference(): Promise<void> {
  const frame = parseDurableId("fixture:surface", "/frame"),
    owner = { x: -1, z: 0 };
  const generator = await VegetationDistribution.prepare({
    frame,
    seed: parseWorldSeed(41017),
    featureKey: "valley/upland",
    minRadiusMm: 500,
    maxRadiusMm: 1000,
    minSpacingMm: 0,
    maxSlopePermille: 0,
  });
  const tile = generator.distribute(owner, {
    frame,
    digest: "f".repeat(64),
    attempts: (c) => (c.x === owner.x && c.z === owner.z ? 3 : 0),
    sample: () => ({ kind: "Supported", heightMm: 902, slopePermille: 0 }),
  });
  postMessage({
    candidates: tile.candidates.map((c) => [
      c.ordinal,
      c.xM,
      c.zM,
      c.radiusMm,
      c.priority,
      c.heightMm,
    ]),
    firstKey: tile.candidates[0]?.key,
  });
}
void generateReference().catch((error: unknown) => {
  postMessage({ error: error instanceof Error ? error.message : "Worker failure" });
});
