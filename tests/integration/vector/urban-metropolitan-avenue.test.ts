import { expect, it } from "vitest";
import { openVectorGeneration, owner, pageBounds, type Page, type VectorMap } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { projectStreet, streets, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
// eslint-disable-next-line no-restricted-imports -- worker's bounded vector sampler.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";

const example = russiaWorldExamples.find((item) => item.name.endsWith("Capital avenue"));
if (!example) throw Error("Missing editable capital avenue example");

function scan(map: VectorMap, coordinate: Page, forbidden = false) {
  const { prepared, issues } = prepareMap(map);
  if (!prepared) throw Error(JSON.stringify(issues));
  const visible = prepared.forPage(coordinate);
  return streets({
    bounds: pageBounds(coordinate), map: visible, reservations: [],
    contextAt: prepared.contextAt,
    ...(forbidden && { protectedLand: () => "editor-preserved-ground" }),
    transitAt(bounds) {
      const map = prepared.featuresFor(bounds);
      return { bounds, map, reservations: [], surface: surfaceFor(map) };
    },
  }, surfaceFor(visible));
}

const lanes = (item: RoadPiece) => projectStreet(item.route, { region: "russia", era: "modern", density: 0.79 }, 1)
  .ports.filter((port) => port.surface === "road").map((port) => port.profile?.lanes);
const wide = (item: RoadPiece) => item.classId === "road" && item.route.links.some((link) => link.width === 24);
const avenuePages = [{ x: -1, z: -3 }, { x: 0, z: -3 }, { x: 1, z: -3 }];

it("joins three native six-lane blocks to two ordinary collector gateways", () => {
  const actual = new Map<string, RoadPiece>();
  const town = example.map;
  for (const page of avenuePages) {
    const { pieces, issues } = scan(town, page);
    expect(issues).toEqual([]);
    expect(pieces.some((p) => p.classId === "road" && p.route.links[0]?.width === 8.8)).toBe(true);
    for (const p of pieces) {
      const earlier = actual.get(p.id);
      if (earlier && (wide(p) || p.route.links.some((l) => l.width === 24))) expect(p.route).toEqual(earlier.route);
      actual.set(p.id, p);
    }
  }
  const spans = [...actual.values()].filter(wide);
  expect(spans).toHaveLength(3);
  for (const p of spans) expect(lanes(p)).toEqual([6, 6]);
  const active = [...actual.values()].filter((p) => p.classId === "junction" && p.route.links.some((l) => l.width === 24));
  const gates = active.filter((p) => p.route.links.some((l) => l.width === 18));
  expect(active.length).toBeGreaterThan(2);
  expect(gates).toHaveLength(2);
  for (const p of gates) {
    expect(p.route.links.map((l) => l.width).sort((a, b) => a - b)).toEqual([10.6, 10.6, 18, 24]);
    expect(lanes(p).sort()).toEqual([2, 2, 4, 6]);
  }
});

it("keeps the third lane on real collision pavement, not merely in port metadata", async () => {
  const p = scan(example.map, { x: 0, z: -3 }).pieces.find((item) => wide(item) && owner(item.at).x === 0);
  if (!p) throw Error("Missing central six-lane carriageway");
  const actual = await openVectorGeneration(example.map).page({ page: owner(p.at), lod: 1 });
  expect(actual.issues).toEqual([]);
  const road = actual.instances.find((i) => i.id === p.id);
  if (!road) throw Error("Missing core avenue road draw");
  const grid = new SurfaceGrid(pageBounds(owner(p.at)));
  for (const mesh of road.meshes) Array.from(grid.add(road, mesh));
  // ±8.8 m lie in the two outer traffic lanes. ±10.8 m are the existing
  // 2 m sidewalks; the full half-corridor is 12 m including the kerbs.
  const across = (x: number) => ({
    x: road.at.x + Math.cos(road.yaw) * x,
    z: road.at.z - Math.sin(road.yaw) * x,
  });
  for (const side of [-1, 1]) {
    const lane = across(side * 8.8);
    expect(grid.sample(lane.x, lane.z)?.kind).toBe("road");
    const walk = across(side * 10.8);
    expect(grid.sample(walk.x, walk.z)?.kind).toBe("walk");
  }
}, 30000);

it("does not widen the smaller regional town, a protected site or the drawn mixed street", () => {
  const quiet = russiaWorldExamples.find((item) => item.name.endsWith("Seeded long avenue"));
  const edited = russiaWorldExamples.find((item) => item.name.endsWith("Staggered market junctions"));
  if (!quiet || !edited) throw Error("Missing existing editable maps");
  for (const page of avenuePages) {
    expect(scan(quiet.map, page).pieces.some(wide)).toBe(false);
    expect(scan(example.map, page, true).pieces.some(wide)).toBe(false);
    expect(scan({ ...example.map, context: { ...example.map.context, region: "american" } }, page).pieces.some(wide)).toBe(false);
  }
  const signed = scan(edited.map, { x: -1, z: 0 }).pieces
    .find((p) => p.classId === "junction" && Math.abs(p.at.x + 44) < 0.1 && Math.abs(p.at.z) < 0.1);
  if (!signed) throw Error("Missing drawn crossroad");
  expect(signed.route.links.map((l) => l.width).sort((a, b) => a - b)).toEqual([10.6, 18, 18]);
});


it("leaves the widened gateway apron and its walking band free of worksite fences", async () => {
  const page = { x: -1, z: -3 };
  const actual = await openVectorGeneration(example.map).page({ page, lod: 1 });
  expect(actual.issues).toEqual([]);
  const gate = actual.instances.find((p) => p.classId === "junction" &&
    Math.hypot(p.at.x + 90.3546, p.at.z + 358.9091) < 0.05);
  if (!gate) throw Error("Missing collector gateway");
  // Work from the actual street surfaces and actual installed fence vertices.
  // The old radial sweeps allowed the worksite corner into this paved fan.
  const grid = new SurfaceGrid(pageBounds(page));
  for (const mesh of gate.meshes) Array.from(grid.add(gate, mesh));
  const fences = actual.instances.filter((p) => p.id.includes(":hoarding:") &&
    Math.hypot(p.at.x - gate.at.x, p.at.z - gate.at.z) < 70);
  const contacts = new Set<string>();
  for (const post of fences) {
    const c = Math.cos(post.yaw), s = Math.sin(post.yaw);
    for (const { positions } of post.meshes) {
      for (let i = 0; i < positions.length; i += 3) {
        const y = Number(positions[i + 1]);
        if (Math.abs(y) > 0.28) continue;
        const x = Number(positions[i]), z = Number(positions[i + 2]);
        const ground = grid.sample(post.at.x + x * c + z * s, post.at.z + z * c - x * s, post.at.y + y);
        if (ground) contacts.add(post.id + ":" + ground.kind);
      }
    }
  }
  expect([...contacts]).toEqual([]);
  expect(actual.instances.some((p) => p.classId === "apartment" || p.classId === "commercial"))
    .toBe(true);
}, 30000);
