import { expect, it } from "vitest";
import { LIMITS, openVectorGeneration, owner,
  type Instance, type VectorMap } from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
/* eslint-disable no-restricted-imports -- Verify the native soil contact, not a proxy. */
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { surfaceFor } from "../../../asset-packs/generation/terrain";
import { groveFootprint } from "../../../asset-packs/generation/terrain/grove-ground";
/* eslint-enable no-restricted-imports */

function example(suffix: string) {
  const map = russiaWorldExamples.find((e) => e.name.endsWith(suffix))?.map;
  if (!map) throw Error("Editable scenario missing: " + suffix);
  return map;
}

function localStands(rows: readonly Instance[]) {
  return rows.filter((i) => i.params?.habitat === "grove" ||
    (i.classId === "tree" && i.id.startsWith('["plant",5,')));
}

const sig = (p: Instance) => [p.id, p.at, p.yaw] as const;
const sizes = (p: Instance) => p.meshes.reduce((n, m) => n + m.indices.length / 3, 0);

function raiseRiverNeighbourhoods(map: VectorMap, urbanRelief: number): VectorMap {
  return { ...map, features: [...map.features, ...map.features.flatMap((f) =>
    f.kind === "area" && (f.id === "South-lanes" || f.id === "Upper-yard-pocket")
      ? [{ id: "Ground-fit-" + f.id, kind: "area" as const, role: "context" as const,
        points: f.points, priority: 1, context: { urbanRelief, ...(f.context?.density === undefined ? {} : { density: f.context.density }) } }]
      : [])] };
}

it("keeps authored River Town groves on true dry ground across all native tiers", async () => {
  const base = example(" · River town"), raised = raiseRiverNeighbourhoods(base, 1);
  const plan = prepareMap(raised).prepared;
  if (!plan) throw Error("Editable contours were rejected");
  const world = openVectorGeneration(raised);
  for (const [page, density] of [[{ x: -2, z: -2 }, 0.27], [{ x: 1, z: 1 }, 0.26]] as const) {
    const land = surfaceFor(plan.forPage(page));
    const crowns: unknown[][] = [], herbs: ReturnType<typeof sig>[][] = [];
    let residentFar: Instance[] = [];
    for (const lod of [1, 0, 2] as const) {
      const result = await world.page({ page, lod });
      expect(result.issues).toEqual([]);
      const stamp = { page, lod, epoch: 1, revision: 1 };
      expect(packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp))).toBeLessThan(LIMITS.pageBytes);
      const vegetation = localStands(result.instances).filter((i) => plan.contextAt(i.at).density === density);
      const trees = vegetation.filter((i) => i.classId === "tree");
      const understory = vegetation.filter((i) => i.classId === "grass");
      expect(trees.length).toBeGreaterThanOrEqual(17);
      expect(understory.length).toBeGreaterThanOrEqual(lod === 2 ? 0 : 80);
      if (lod === 2) {
        expect(understory.every(i => Number(i.params?.groveFarRadius) > 0)).toBe(true);
        const close = new Map((herbs[0] ?? []).map(([id, at, yaw]) =>
          [id, [at, yaw] as const] as const));
        for (const i of understory) expect(close.get(i.id)).toEqual([i.at, i.yaw]);
      }
      crowns.push(trees.map(sig));
      if (lod === 2) residentFar = trees;
      if (lod !== 2) herbs.push(understory.map(sig));
      let soilContacts = 0;
      for (const i of vegetation) {
        expect(owner(i.at)).toEqual(page);
        expect(land.waterAt(i.at)).toBeUndefined();
        expect(land.urbanLiftAt(i.at)).not.toBe(0);
        const sink = land.groundAt(i.at) - i.at.y;
        expect(sink).toBeGreaterThanOrEqual(-1e-7);
        expect(sink).toBeLessThanOrEqual(0.0520001);
        if (i.classId === "tree") {
          const foot = land.bearing(groveFootprint(i.at, 0.8));
          expect(foot?.min).toBeCloseTo(i.at.y + 0.002, 5);
          expect(sizes(i)).toBeGreaterThan(0);
          continue;
        }
        const c = Math.cos(i.yaw), s = Math.sin(i.yaw);
        for (const m of i.meshes) {
          expect(m.part === "grasses" || m.part === "scrub").toBe(true);
          // Each existing fan is paired bottom/top on both rims. Dull or
          // translucent pixels cannot count as native contact evidence.
          for (let j = 0; j < m.positions.length; j += 6) {
            const x = m.positions[j]!, z = m.positions[j+2]!;
            const p = { x: i.at.x + c*x + s*z, z: i.at.z - s*x + c*z };
            expect(i.at.y + m.positions[j+1]! - land.groundAt(p)).toBeLessThanOrEqual(1e-6);
            soilContacts++;
          }
        }
      }
      if (lod !== 2) expect(soilContacts).toBeGreaterThan(500);
    }
    expect(crowns[0]).toEqual(crowns[1]);
    expect(crowns[0]).toEqual(crowns[2]);
    expect(herbs[0]).toEqual(herbs[1]);
    // Beyond native Far, test the actual indexed stem spans in the skyline
    // batch, not a second invocation of the same JavaScript chair formula.
    if (page.x === -2) {
      const survey = await world.page({page, lod:2, horizon:true});
      expect(survey.issues).toEqual([]);
      expect(survey.instances.some(i => i.params?.groveFarRadius !== undefined)).toBe(false);
      const shared = new Map(residentFar.map(i=>[i.id,i.at.y]));
      let confirmed = 0;
      for (const i of survey.instances) for (const m of i.meshes) for (const span of m.surfaces ?? []) {
        const height = shared.get(span.part);
        if (height === undefined) continue;
        const used = new Set(m.indices.slice(span.firstIndex, span.firstIndex + span.indexCount));
        const first = Math.min(...used);
        // The serialized summer skyline emits the 3-ray bark tube before
        // foliage. Its first ring is tilted with the growth axis, so its
        // lowest vertex is not the soil socket; its centroid is. The fourth
        // vertex closes the UV seam and must not be counted twice.
        let centroid = 0, smallestClearance = Infinity;
        for (let n=0; n<3; n++) {
          expect(used.has(first+n)).toBe(true);
          const base = (first+n)*3;
          const p = { x: i.at.x + m.positions[base]!, z: i.at.z + m.positions[base+2]! };
          const y = i.at.y + m.positions[base+1]!;
          smallestClearance = Math.min(smallestClearance,y-land.groundAt(p));
          centroid += y/3;
        }
        expect(centroid).toBeCloseTo(height,5);
        expect(smallestClearance).toBeLessThanOrEqual(0);
        confirmed++;
      }
      expect(confirmed).toBeGreaterThanOrEqual(10);
    }
  }
}, 28000);

it("distinguishes real hilly Kama planting from Western's meadow and preserves explicit zero and winter", async () => {
  const kama = example("Kama hillside gardens"), western = example("Western hillside quarter");
  const p={ x: 2, z: 1 }, q={ x: -3, z: 1 };
  const locality = (x: number, z: number) => x >= 260 && x <= 332 && z >= 136 && z <= 250;
  const natural = await openVectorGeneration(kama).page({page:p, lod:1});
  expect(natural.issues).toEqual([]);
  expect(localStands(natural.instances).some(i=>i.classId==="grass"&&locality(i.at.x,i.at.z))).toBe(true);
  const westernScene = await openVectorGeneration(western).page({page:q, lod:1});
  expect(westernScene.issues).toEqual([]);
  expect(localStands(westernScene.instances).filter(i=>i.at.x>=-380&&i.at.x<=-264&&i.at.z>=136&&i.at.z<=248))
    .toHaveLength(0);
  expect(westernScene.instances.some(i=>i.source==="Western-courts" && i.classId==="road")).toBe(true);
  const thaw = example(" · River town");
  const raised = raiseRiverNeighbourhoods(thaw, 1);
  const page = { x: -2, z: -2 };
  const density=0.27;
  const scenes: Instance[][] = [];
  for (const m of [
    thaw, raiseRiverNeighbourhoods(thaw,0),
    { ...raised, context:{ ...raised.context, winter:1, snow:1 } },
    { ...raised, context:{ ...raised.context, plantCover:0 } },
  ]){
    const model=prepareMap(m).prepared;
    if(!model)throw Error("Unable to resolve explicit author controls");
    const result=await openVectorGeneration(m).page({page,lod:1});
    expect(result.issues).toEqual([]);
    scenes.push(localStands(result.instances).filter(i=>model.contextAt(i.at).density===density));
  }
  const [unpainted,zero,winter,noPlants]=scenes;
  expect(unpainted?.length).toBeGreaterThan(80);
  expect(zero?.map(sig)).toEqual(unpainted?.map(sig));
  expect(winter?.filter(i=>i.classId==="grass")).toHaveLength(0);
  expect(winter?.some(i=>i.classId==="tree")).toBe(true);
  expect(noPlants).toHaveLength(0);
}, 28000);
