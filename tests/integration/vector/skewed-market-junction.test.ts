import { expect, it } from "vitest";
import { pageBounds, type Context, type Page } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { directTraffic, projectStreet, streets, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { type Point, type RoutePort } from "@scenurgy/routes-pack/core";
import { checkRoadJoin } from "@scenurgy/routes-pack/roadway";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
// eslint-disable-next-line no-restricted-imports -- the exact same context sampler as the worker.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";

const preset = russiaWorldExamples.find((e) => e.name === "Mixed city · Staggered market junctions");
if (!preset) throw Error("The actual editable staggered market example must exist");
if (preset.map.seed !== 36107) throw Error("The demo and native capture must use the same seed");
const { prepared, issues } = prepareMap(preset.map);
if (!prepared || issues.length) throw Error(JSON.stringify(issues));
const sampleContext = prepared.contextAt;

/** @param page - Signed bounds, with the same visible map and terrain as the worker.
 * @returns Generated topology, not a hand-assembled JSX preview. */
function plan(page: Page) {
  if (!prepared) throw Error("Missing admitted map");
  const map = prepared.forPage(page);
  const result = streets({ bounds: pageBounds(page), map, contextAt: prepared.contextAt,
    reservations: [] }, surfaceFor(map));
  expect(result.issues).toEqual([]);
  return result.pieces;
}

/** @param pieces - Native street requests with their source coordinates.
 * @param x - One of the two distinct editable junction centres in metres.
 * @returns The independently constructed three-arm hub at the signed address. */
function hub(pieces: readonly RoadPiece[], x: number) {
  const piece = pieces.find((p) => p.classId === "junction" && Math.abs(p.at.x - x) < 1e-6 &&
    Math.abs(p.at.z - (x < 0 ? 0 : 10)) < 1e-6);
  if (!piece) throw Error("Missing original authored T socket at " + String(x));
  expect(piece.route.links.map((l) => l.width).sort((a,b) => a-b)).toEqual([10.6, 18, 18]);
  return piece;
}

/** @param piece - Owner's locked local-to-world transform.
 * @param ports - Native measured physical strips including raised sidewalk.
 * @returns The same frames in world coordinates, preserving direction, up and metre widths. */
function absolute(piece: RoadPiece, ports: readonly RoutePort[]) {
  const c = Math.cos(piece.yaw), s = Math.sin(piece.yaw);
  const heading = ([x,y,z]: Point): Point => [x*c+z*s, y, z*c-x*s];
  return ports.map((port) => {
    const [x,y,z] = heading(port.center);
    const p = piece.at;
    return { ...port, center: [x+p.x, y+p.y, z+p.z] as const,
      right: heading(port.right), forward: heading(port.forward) };
  });
}

const survey = () => plan({ x: 0, z: 0 });
type Native = ReturnType<typeof projectStreet>;
const parts = (mesh: Native) => mesh.meshes.flatMap((m) =>
  (m.surfaces ?? []).map((s) => ({ m, s })));
const members = (piece: Native, label: string) => piece.ports.filter((p) =>
  p.id === label || p.id.startsWith(label + "."));

/** @param piece - Unchanged centreline geometry exposed by the normal planner.
 * @param c - District inherited at that centre.
 * @returns Native decorated routes and actual cover at all joints, at each LOD. */
function decorated(piece: RoadPiece, c: Context) {
  const result = directTraffic(piece, c);
  if (!result || !result.route.pairedLandings) throw Error("A marked feeder lacks both lowered sidewalk banks");
  const feeder = piece.route.links.findIndex((l) => l.width < 18);
  expect(result.route.nodes).toBe(piece.route.nodes);
  expect(result.route.links.map((l) => !!l.crossing)).toEqual(piece.route.links.map((_, i) => i === feeder));
  expect(result.posts.map((p) => p.params.symbol).sort()).toEqual(["priority", "priority", "yield"]);
  return { route: result.route, feeder };
}

it("retains independent staggered T axes at a signed boundary and physically mates all six arms", () => {
  const left = plan({ x: -1, z: 0 }), right = survey();
  const seen = new Set<string>();
  const major = new Set<string>();
  for (const x of [-44, 34]) {
    const junction = hub(x < 0 ? left : right, x);
    const mirror = hub(x < 0 ? right : left, x);
    expect(mirror.route).toEqual(junction.route);
    const c = sampleContext(junction.at);
    expect(c.region).toBe(x < 0 ? "russia" : "american");
    const { route, feeder } = decorated(junction, c);
    for (const lod of [0,1,2] as const) {
      const native = projectStreet(route, c, lod);
      // Endpoint matrices, measured port widths and physical sockets
      // cannot silently change merely to make a zebra look aligned.
      expect(native.ports).toEqual(projectStreet(junction.route, c, lod).ports);
      expect(native.ports.filter(p => p.surface === "walk")).toHaveLength(6);
      expect(native.ports.filter(p => p.surface === "road").map(p => p.profile?.lanes).sort())
        .toEqual([2,4,4]);
      const painted = parts(native).filter(({s}) => s.part.includes(".crossing."));
      expect(painted.length).toBeGreaterThan(5);
      expect(painted.every(({s}) => s.part.includes("link.e" + String(feeder) + "."))).toBe(true);
      for (const side of ["left","right"]) {
        const all = parts(native).filter(({s}) => s.part.includes(
          "link.e" + String(feeder) + "." + side + ".zebra-ramp"
        ));
        expect(all.length).toBeGreaterThan(0);
        const y: number[] = [];
        for (const {m,s} of all) {
          for (let j = s.firstIndex; j < s.firstIndex + s.indexCount; j++) {
            const v = m.indices[j];
            if (v === undefined) throw Error("Unbound curb ramp index");
            y.push(Number(m.positions[v*3+1]));
          }
        }
        expect(Math.min(...y)).toBeCloseTo(0, 5);
        expect(Math.max(...y)).toBeGreaterThan(0.14);
      }
      if (lod !== 1) continue;
      for (const [i, link] of route.links.entries()) {
        const tip = absolute(junction, members(native, "link.e" + String(i) + ".end"));
        expect(tip).toHaveLength(3);
        const centre = tip.find((p) => p.surface === "road")?.center;
        if (!centre) throw Error("No native lane mouth");
        // Search the actual neighbouring centreline ends, never mass-match
        // every page's geometry. The chosen mate must pass all three strips.
        const near = [...left, ...right].filter((p) => p.classId === "road" &&
          p.route.links[0]?.width === link.width &&
          p.route.nodes.some(({ x: a, z: b }) => {
            const px = p.at.x + a * Math.cos(p.yaw) + b * Math.sin(p.yaw);
            const pz = p.at.z + b * Math.cos(p.yaw) - a * Math.sin(p.yaw);
            return Math.hypot(px - centre[0], pz - centre[2]) < 0.005;
          }));
        const mate = near.find((p) => {
          const projected = projectStreet(p.route, sampleContext(p.at), 1);
          return ["start", "end"].some((end) => checkRoadJoin(
            tip, absolute(p, members(projected, "link.e0." + end)),
          ).ok);
        });
        if (!mate) throw Error("No receiving physical road and walks for " + String(x) + ":" + String(i));
        if (i === feeder) seen.add(mate.source);
        else major.add(mate.id);
      }
    }
  }
  expect([...seen].sort()).toEqual(["North-workshop-feed", "South-market-feed"]);
  // The shared course between the two T mouths is a real common road.
  expect(major.size).toBe(3);
});

it("does not paint an unserved skewed feeder or put a sign on an absent walk", () => {
  const source = hub(survey(), 34);
  const c = sampleContext(source.at);
  const index = source.route.links.findIndex((l) => l.width < 18);
  const banks = [
    [0, 2.9],
    [2.9, 0],
    [1.249, 2.0],
    [1.25, 2.0],
  ] as const;
  for (const walks of banks) {
    const route = { ...source.route, links: source.route.links.map((l, i) =>
      i === index ? { ...l, walks } : l) };
    const plan = directTraffic({ ...source, route }, c);
    if (!plan) throw Error("The arterial's existing priority should remain");
    const counts = plan.posts.filter(p => p.params.symbol === "yield");
    expect(counts).toHaveLength(walks[0] ? 1 : 0);
    expect(!!plan.route.pairedLandings).toBe(Math.min(...walks) >= 1.25);
    expect(plan.route.links.filter((l) => l.crossing)).toHaveLength(walks[0] === 1.25 ? 1 : 0);
  }
});

it("does not apply the narrow treatment to historic, raised, reserved or highly skewed mouths", () => {
  const source = hub(survey(), 34), c = sampleContext(source.at), route = source.route;
  expect(directTraffic(source, { ...c, era: "medieval" })).toBeUndefined();
  expect(directTraffic({ ...source, classId: "interchange" }, c)).toBeUndefined();
  for (const variant of [
    { ...route, nodes: route.nodes.map((n,i) => i === 1 ? { ...n, y: 0.5 } : n) },
    { ...route, tram: [{ id: "reserved", a: { x:0,z:-8 }, b:{x:0,z:8},
      width:12, height:0, length:16, start:0, end:16 }] },
    { ...route, links: route.links.map((l,i) =>
      i === 0 ? { ...l, deck: { piers:0, baseY:-2 } } : l) },
    { ...route, nodes: route.nodes.map((n,i) =>
      i === route.links.find(l => l.width < 18)?.to ? { ...n, x: 1, z: 12 } : n) },
  ])
    expect(directTraffic({ ...source, route: variant }, c)?.route.pairedLandings).toBeUndefined();
});
