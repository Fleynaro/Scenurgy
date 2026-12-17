import { expect, it } from "vitest";
import { LIMITS, openVectorGeneration, owner, pageBounds, type Instance, type Page } from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
/* eslint-disable no-restricted-imports -- Compare emitted stock to the same signed terrain and context as placement. */
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { surfaceFor } from "../../../asset-packs/generation/terrain";
/* eslint-enable no-restricted-imports */

type Habitat = "meadow" | "grove";
const sites = [
  { name: "Western hillside quarter", page: { x: -3, z: 1 }, density: .42, habitat: "meadow" },
  { name: "River town", page: { x: -2, z: -2 }, density: .27, habitat: "grove" },
] as const satisfies readonly { name: string; page: Page; density: number; habitat: Habitat }[];

/** @param item - Installed non-bush ground cover in metres.
 * @returns Actual top above the blade's graded seat and draw triangles,
 * decoupled from authored slope and from the shared colour atlas. */
function shape(item: Instance) {
  let top = 0;
  let triangles = 0;
  const reaches: number[] = [];
  for (const m of item.meshes) {
    const ny = m.normals?.[1] ?? 1;
    const slope = -(m.normals?.[2] ?? 0) / ny;
    for (let j = 0; j < m.positions.length; j += 3) {
      const x = m.positions[j] ?? 0, z = m.positions[j + 2] ?? 0;
      top = Math.max(top, (m.positions[j + 1] ?? 0) - slope * z);
      reaches.push(Math.hypot(x, z));
    }
    triangles += m.indices.length / 3;
  }
  return { top, triangles, reach: Math.max(...reaches) };
}

const grass = (i: Instance) => i.providerId === "generation:edge-flora" && i.classId === "grass";
const signature = (i: Instance) => [i.id, i.at, i.yaw] as const;
const median = (values: readonly number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

it.each(sites)("keeps dry rooted summer clumps distinct in $name", async ({ name, page, density, habitat }) => {
  const map = russiaWorldExamples.find(e => e.name.endsWith(name) && !e.map.context?.winter)?.map;
  if (!map) throw Error("Missing editable draw");
  const source = prepareMap(map).prepared;
  if (!source) throw Error("Invalid editable draw");
  const ground = surfaceFor(source.forPage(page));
  const world = openVectorGeneration(map);
  const roots = [];
  for (const lod of [1, 0, 2] as const) {
    const result = await world.page({ page, lod });
    expect(result.issues).toEqual([]);
    const stamp = { page, lod, epoch: 1, revision: 1 };
    expect(packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp))).toBeLessThan(LIMITS.pageBytes);
    const found = result.instances.filter(i => grass(i) && i.params?.habitat === habitat &&
      i.params?.brush === false && source.contextAt(i.at).density === density);
    if (lod === 2) {
      const distant = result.instances.filter(grass);
      expect(distant.every(i =>
        i.params?.habitat === "grove" && Number(i.params.groveFarRadius) > 0)).toBe(true);
      if (habitat === "grove") expect(found.length).toBeGreaterThan(0);
      else expect(found).toHaveLength(0);
      continue;
    }
    const grid = new SurfaceGrid(pageBounds(page));
    for (const i of result.instances)
      if (i.classId === "terrain" || i.classId === "water")
        for (const m of i.meshes) for (const _ of grid.add(i, m)) { /* retain native triangle contacts */ }
    for (const i of found) {
      const seat = grid.sample(i.at.x, i.at.z, i.at.y + .4);
      expect(owner(i.at), i.id).toEqual(page);
      expect(seat?.kind, i.id).toBe("terrain");
      expect(Math.abs((seat?.y ?? Infinity) - i.at.y), i.id).toBeLessThanOrEqual(.13);
      expect(ground.waterAt(i.at), i.id).toBeUndefined();
      expect(ground.landscape.survey(i.at).road, i.id).toBeGreaterThan(6.5);
    }
    roots.push(found.map(signature));
    expect(found.length).toBeGreaterThanOrEqual(20);
    expect(new Set(found.flatMap(i => i.meshes)).size).toBeLessThanOrEqual(3 * 5);
    const shaped = found.map(shape);
    expect(shaped.every(x => x.reach <= 2.04 && x.triangles <= (lod === 0 ? 168 : 68))).toBe(true);
    const managed = shaped.filter(x => x.top < .38 && x.triangles === (lod === 0 ? 96 : 32));
    const short = shaped.filter(x => x.top >= .53 && x.top < .65);
    const tall = shaped.filter(x => x.top > .74);
    if (habitat === "meadow") {
      expect(managed.length).toBeGreaterThan(found.length / 2);
      expect(shaped.length - managed.length).toBeGreaterThanOrEqual(3);
      expect(median(shaped.map(x => x.top))).toBeLessThan(.38);
    } else {
      expect(managed).toHaveLength(0);
      expect(short.length).toBeGreaterThanOrEqual(5);
      expect(tall.length).toBeGreaterThanOrEqual(5);
    }
    console.log("Grass habitats", JSON.stringify({ name, lod, roots: found.length, managed: managed.length,
      short: short.length, tall: tall.length, totalTriangles: shaped.reduce((n, x) => n + x.triangles, 0) }));
  }
  expect(roots[0]).toEqual(roots[1]);
}, 25_000);

it("does not add managed stock to a dormant winter meadow or explicit zero cover", async () => {
  const map = russiaWorldExamples.find(e => e.name.endsWith("Western hillside quarter"))?.map;
  if (!map) throw Error("Missing editable hillside");
  const page = { x: -3, z: 1 };
  for (const patch of [{ winter: 1, snow: 0 }, { plantCover: 0 }] as const) {
    const dormant = { ...map, context: { ...map.context, ...patch },
      features: map.features.map(f => f.id === "Western-hillside" ? { ...f, context: { ...f.context, ...patch } } : f) };
    const result = await openVectorGeneration(dormant).page({ page, lod: 1 });
    expect(result.issues).toEqual([]);
    const source = prepareMap(dormant).prepared;
    if (!source) throw Error("Missing signed control");
    const field = surfaceFor(source.forPage(page));
    const meadow = result.instances.filter(i => grass(i) && i.params?.habitat === "meadow" && i.params?.brush === false);
    expect(meadow.length).toBeGreaterThanOrEqual(10);
    for (const root of meadow) {
      const local = source.contextAt(root.at);
      if ("winter" in patch) {
        expect(local.winter).toBe(1);
        expect(local.snow).toBe(0);
      } else {
        // Natural-cover zero vetoes the new choice, not the original managed
        // town planting outside authored woodland. Confirm both conditions.
        expect(local.plantCover).toBe(0);
        expect(field.landscape.survey(root.at).forest).toBeGreaterThan(0);
      }
      expect(shape(root).triangles).not.toBe(32);
      expect(root.params?.shoots).toBeUndefined();
    }
  }
}, 25_000);
