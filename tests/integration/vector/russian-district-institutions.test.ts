import { strict as assert } from "node:assert";
import { it } from "vitest";
import { openVectorGeneration, type VectorMap } from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";

/** Read the real editor preset; page and lot identifiers below are
 * observational fixtures, never supplied to generation as overrides. */
function drawing(name: string) {
  const match = russiaWorldExamples.find(example => example.name.endsWith(name));
  assert.ok(match);
  return match.map;
}

const homes = ["~auto:0:0:region", 1, -2, "s", 1] as const;
const river = ["River-town", -1, 2, "e", 0] as const;
const centre = ["River-town", 0, 0, "w", 1] as const;
type Site = readonly [string, number, number, string, number];

async function occurrence(map: VectorMap, x: number, z: number, site: Site, lod: 0 | 1 | 2) {
  // Inspect this occurrence through the same bounded viewport as the editor.
  // The actual street survey, site nomination and native supplier still run.
  const [u,v] = site === homes ? [183,-108] : site === river ? [-152,183] : [-36,61];
  const crop = {min:{x:u-3,z:v-3},max:{x:u+3,z:v+3}};
  const result = await openVectorGeneration(map).page({ page: { x, z }, lod, crop });
  assert.deepEqual(result.issues, []);
  const [town, ...address] = site;
  return result.instances.find(item => item.id === JSON.stringify(["streets", town, "parcel", ...address]));
}

for (const [map, x, z, site, purpose, roof, windows, inscription] of [
  ["Seeded panel estates", 1, -1, homes, "clinic", "flat", "punched", "ПОЛИКЛИНИКА"],
  ["River town", -2, 1, river, "community", "vault", "ribbon", "ДК"],
] as const) {
  it("builds the district " + purpose + " on its own walkable collector address at every LOD", async () => {
    const positions = [];
    for (const lod of [2, 1, 0] as const) {
      const item = await occurrence(drawing(map), x, z, site, lod);
      assert.ok(item?.providerId === "buildings.commercial");
      assert.equal(item.params?.purpose, purpose);
      assert.equal(item.params?.roof, roof);
      assert.equal(item.params?.windowStyle, windows);
      assert.equal(item.params?.signScript, "cyrillic");
      assert.ok(item.meshes.some(mesh => mesh.indices.length > 0));
      const labels = new Map<string, Set<number>>();
      for (const mesh of item.meshes) for (const part of mesh.surfaces ?? []) {
        const match = /^(.*[.]sign)[.]letter(\d+)$/.exec(part.part);
        if (!match || !match[1] || !part.indexCount) continue;
        const seen = labels.get(match[1]) ?? new Set<number>();
        seen.add(Number(match[2]));
        labels.set(match[1], seen);
      }
      assert.ok([...labels.values()].some(letters => letters.size === inscription.length));
      positions.push([item.at.x, item.at.y, item.at.z, item.yaw]);
    }
    assert.deepEqual(positions[0], positions[1]);
    assert.deepEqual(positions[0], positions[2]);
  }, 50_000);
}

it("retains the city theatre and suppresses a neighbourhood clinic across a painted industrial edge", async () => {
  const downtown = await occurrence(drawing("River town"), -1, 0, centre, 1);
  assert.equal(downtown?.params?.purpose, "theatre");
  const base = drawing("Seeded panel estates");
  // A thin industrial strip 4–5 m east of the building centre cuts the
  // lease, without touching its origin or the surrounding collector road.
  const town: VectorMap = { ...base, features: [...base.features, {
    id: "Factory-boundary", kind: "area", role: "context", priority: 12,
    points: [{x:187,z:-110},{x:188,z:-110},{x:188,z:-106},{x:187,z:-106}],
    context: { landUse:"industrial" },
  }]};
  const edited = await occurrence(town, 1, -1, homes, 1);
  assert.ok(edited && edited.params?.purpose !== "clinic");
  assert.notEqual(edited.params?.purpose, "community");
}, 35_000);
