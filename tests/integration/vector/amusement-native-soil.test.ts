import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { it } from "vitest";
import {
  openVectorGeneration,
  pageBounds,
  type Page,
  type PageResult,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { pointInPolygon } from "../../../asset-packs/generation/core/geometry";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import {
  packetBytes,
  readPacket,
} from "../../../apps/client/generation/packet";

const grounds = [
  { x: -361.947419, z: -74.354019 },
  { x: -222.087551, z: -68.091637 },
  { x: -226.113369, z: 21.818278 },
  { x: -365.973236, z: 15.555896 },
];
const main = { x: -3, z: -1 };
const east = { x: -2, z: -1 };
const front = { x: -3, z: 0 };
const survey = { x: -4, z: -2 };

/** An actual open Mixed district beside an existing boulevard, not a
 * synthetic plot of uniform soil. The only comparison change requests
 * planting; the covered ride stays in both independent worlds. */
function drawing(siteGreens: boolean): VectorMap {
  const preset = russiaWorldExamples.find((p) =>
    p.name.endsWith("· River town"),
  );
  assert.ok(preset);
  assert.equal(preset.map.seed, 23041);
  return {
    ...preset.map,
    features: [
      ...preset.map.features,
      {
        id: "Garden-grounds",
        kind: "area",
        role: "district",
        priority: 2,
        points: grounds,
        context: {
          landUse: "mixed",
          density: 0,
          parkPaths: 0.84,
          urbanDetail: 0.93,
          centrality: 0.43,
          urbanRelief: 0,
        },
        required: [
          {
            id: "covered-wing",
            classId: "amusement-court",
            params: { grounds: "district", bumperCars: true, siteGreens },
          },
        ],
      },
    ],
  };
}

function digest(...views: ArrayBufferView[]) {
  const h = createHash("sha256");
  for (const v of views)
    h.update(Buffer.from(v.buffer, v.byteOffset, v.byteLength));
  return h.digest("hex");
}
function civilStock(result: PageResult) {
  const h = createHash("sha256");
  const kept = new Set([
    "road",
    "junction",
    "house",
    "apartment",
    "bridge",
    "interchange",
  ]);
  for (const i of result.instances
    .filter((i) => kept.has(i.classId))
    .sort((a, b) => a.id.localeCompare(b.id))) {
    h.update(
      JSON.stringify([i.id, i.at, i.yaw, i.context, i.params, i.providerId]),
    );
    for (const m of i.meshes) {
      h.update(JSON.stringify([m.part, m.material, m.color, m.surfaces]));
      h.update(
        digest(
          m.positions,
          m.indices,
          ...(m.normals ? [m.normals] : []),
          ...(m.colors ? [m.colors] : []),
          ...(m.flow ? [m.flow] : []),
        ),
      );
    }
  }
  return h.digest("hex");
}
function observe(result: PageResult, address: Page) {
  assert.deepEqual(result.issues, []);
  const bounds = pageBounds(address);
  const land = result.instances.find(
    (i) =>
      i.at.x === bounds.min.x &&
      i.at.z === bounds.min.z &&
      (i.classId === "terrain" || i.classId === "survey"),
  );
  const terrain = land?.meshes.find((m) => m.part === "terrain");
  assert.ok(terrain?.colors && terrain.normals);
  const nodes = new Map<
    string,
    { x: number; z: number; rgb: readonly [number, number, number] }
  >();
  for (let j = 0; j < terrain.positions.length / 3; j++) {
    const x = bounds.min.x + Number(terrain.positions[j * 3]),
      z = bounds.min.z + Number(terrain.positions[j * 3 + 2]);
    const k = j * 4;
    nodes.set(x + ":" + z, {
      x,
      z,
      rgb: [
        Number(terrain.colors[k]),
        Number(terrain.colors[k + 1]),
        Number(terrain.colors[k + 2]),
      ],
    });
  }
  const paths = civilStock(result);
  const physical = digest(terrain.positions, terrain.indices, terrain.normals);
  return {
    nodes,
    physical,
    paths,
    count: result.instances.filter((i) => i.source === "Garden-grounds").length,
  };
}
function shared(
  a: ReturnType<typeof observe>,
  b: ReturnType<typeof observe>,
  filter: (v: { x: number; z: number }) => boolean,
) {
  let count = 0;
  for (const [id, p] of a.nodes)
    if (filter(p)) {
      assert.deepEqual(b.nodes.get(id), p);
      count++;
    }
  return count;
}

it("paints only the admitted park's grounds, retaining grade, the unchanged outside city and two terrain zippers", async () => {
  const active = openVectorGeneration(drawing(true));
  const read = async (
    from: ReturnType<typeof openVectorGeneration>,
    page: Page,
    at = page,
    horizon?: true,
  ) => {
    const stamp = {
      page,
      lod: 2 as const,
      epoch: 1,
      revision: 1,
      ...(horizon && { horizon }),
    };
    const result = await from.page({
      page,
      lod: 2,
      ...(horizon && { horizon }),
    });
    const bytes = packetBytes(
      readPacket({ result, stamp, elapsedMs: 0 }, stamp),
    );
    assert.ok(bytes > 0);
    return observe(result, at);
  };
  const before = await read(openVectorGeneration(drawing(false)), main);
  const after = await read(active, main);
  assert.ok(before.count > 30 && after.count >= before.count);
  assert.equal(after.physical, before.physical);
  assert.equal(after.paths, before.paths);
  let changed = 0,
    greening = 0;
  for (const [id, p] of after.nodes) {
    const previous = before.nodes.get(id);
    assert.ok(previous);
    if (previous.rgb.every((v, j) => v === p.rgb[j])) continue;
    assert.ok(pointInPolygon(p, grounds), `Unrelated terrain changed at ${id}`);
    changed++;
    if (p.rgb[1] - p.rgb[2] > 0.07 && previous.rgb[1] - previous.rgb[2] < 0.055)
      greening++;
  }
  assert.ok(
    changed >= 80 && greening >= 45,
    JSON.stringify({ changed, greening }),
  );
  const x = -256,
    z = 0;
  assert.equal(
    shared(after, await read(active, east), (p) => p.x === x),
    33,
  );
  assert.equal(
    shared(after, await read(active, front), (p) => p.z === z),
    33,
  );
  const wide = await read(active, survey, main, true);
  assert.equal(
    shared(after, wide, (p) => p.x === x),
    33,
  );
  assert.equal(
    shared(after, wide, (p) => p.z === z),
    33,
  );
}, 60000);
