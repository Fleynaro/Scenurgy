import { strict as assert } from "node:assert";
import { it } from "vitest";
import { LIMITS, openVectorGeneration, type Lod, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
/* eslint-disable no-restricted-imports -- Compare the exact unmodified stock and native land samples. */
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { aggregateTint } from "../../../asset-packs/generation/terrain/aggregate";
import { LandSurface, PITCH } from "../../../asset-packs/generation/terrain/fields";
import { soilSample } from "../../../asset-packs/generation/terrain/surface";
import { pavingProvider } from "../../../asset-packs/generation/urban/forecourt";
import { address, offset } from "../../../asset-packs/generation/urban/metric";
/* eslint-enable no-restricted-imports */

const defaultCity: VectorMap = { version: 1, mode: "exterior", seed: 1264, features: [],
  context: { region: "russia", era: "modern", density: .77, cost: .42, warmth: .46,
    urbanDetail: .88, centrality: .53, industry: .12 } };
const panelTown = russiaWorldExamples.find(e => e.map.seed === 176)?.map;
if (!panelTown) throw Error("missing signed panel town");
const source = "~auto:0:0:region";
const cases = [
  { map: defaultCity, page: { x: 0, z: -1 }, id: address(source, "parcel", 1, 0, "s", 0) },
  { map: panelTown, page: { x: 0, z: 0 }, id: address(source, "parcel", 0, 0, "s", 1) },
] as const;

function soilSRGB(surface: LandSurface, area: ReturnType<typeof prepareMap>["prepared"], p: XZ) {
  assert(area);
  const x = Math.floor(p.x / PITCH) * PITCH, z = Math.floor(p.z / PITCH) * PITCH;
  const u = (p.x - x) / PITCH, v = (p.z - z) / PITCH, far = u + v > 1;
  const sample = (x: number, z: number) => soilSample(surface, surface.knot(x, z), area.contextAt);
  const a = far ? sample(x + PITCH, z + PITCH) : sample(x, z);
  const b = sample(x + PITCH, z), c = sample(x, z + PITCH);
  const tx = far ? 1 - v : u, tz = far ? 1 - u : v;
  const pigment = aggregateTint("soil").map(v => v ** 2.2);
  return (["r", "g", "b"] as const).map((k, i) =>
    Math.round(255 * Math.max(0, Math.min(1, (a[k] + (b[k] - a[k]) * tx + (c[k] - a[k]) * tz) * pigment[i]!)) ** (1 / 2.2)));
}

for (const site of cases) it("merges the exposed fuel lawn heel into its native terrain: " + site.map.seed, async () => {
  const prepared = prepareMap(site.map).prepared;
  assert(prepared);
  const surface = surfaceFor(prepared.forPage(site.page));
  assert(surface instanceof LandSurface);
  const session = openVectorGeneration(site.map), { page, id } = site;
  for (const lod of [2, 1, 0] as const satisfies readonly Lod[]) {
    const result = await session.page({ page, lod });
    assert.deepEqual(result.issues, []);
    assert(result.instances.some(i => i.id === id && i.classId === "filling-station"));
    for (const hand of [-1, 1]) {
      const lawn = result.instances.find(i => i.id === id + ":lawn:" + hand);
      const mesh = lawn?.meshes[0], tex = mesh?.surfaceMap;
      assert(lawn?.params?.layout === "verge" && mesh && tex && !mesh.colors);
      assert.equal(tex.width, lod === 0 ? 128 : lod === 1 ? 64 : 32);
      assert.equal(tex.rgba.byteLength, tex.width * tex.height * 4);
      const w = Number(lawn.params.width), d = Number(lawn.params.depth), n = tex.width;
      for (const i of [Math.round(n * .31), n >> 1, Math.round(n * .68)]) {
        // Row two is the actual rear boundary (rows zero and one are
        // matching sampler padding). Distant lower mip stock must agree.
        const x = ((i - 2) / (n - 5) - .5) * w;
        const expect = soilSRGB(surface, prepared, offset(lawn.at, lawn.yaw, x, -d / 2));
        const pixel = (2 * n + i) * 4;
        assert([...tex.rgba.slice(pixel, pixel + 3)].every((v, j) => Math.abs(v - expect[j]!) <= 1),
          "a painted strip is still visible right at the rear seam");
      }
      const native = await pavingProvider.build({ id: lawn.id, classId: lawn.classId,
        seed: site.map.seed, lod, params: lawn.params, ...(lawn.context && { context: lawn.context }) });
      const stock = native.asset?.meshes[0];
      assert(stock);
      for (const k of ["positions", "indices", "normals", "surfaces"] as const)
        assert.deepEqual(mesh[k], stock[k], "colour treatment altered original native geometry");
    }
    const stamp = { page, lod, epoch: 1, revision: 1 };
    assert(packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp)) < LIMITS.pageBytes);
  }
}, 120_000);

