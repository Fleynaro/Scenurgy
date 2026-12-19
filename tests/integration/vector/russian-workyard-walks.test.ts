import { expect, it } from "vitest";
import {
  openVectorGeneration,
  owner,
  pageBounds,
  type Area,
  type Context,
  type Page,
  type VectorMap,
  type XZ,
} from "@scenurgy/generation-pack";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { streets, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
// eslint-disable-next-line no-restricted-imports -- Mirror the actual page's indexed authored land-use ownership.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
// eslint-disable-next-line no-restricted-imports -- Measure the provider's physical wheel and shoulder allocation.
import { allocate } from "../../../asset-packs/generation/urban/projection";

const observer = { x: 0, z: 0 };
function drawing(seed: number, role: "city" | "settlement"): VectorMap {
  return {
    version: 1,
    mode: "exterior",
    seed,
    context: {
      region: "russia",
      era: "modern",
      density: role === "city" ? 0.72 : 0.52,
      urbanDetail: 0.85,
      cost: 0.4,
    },
    features: [
      {
        kind: "area",
        id: "town",
        role,
        points: [
          { x: -190, z: -194 },
          { x: 318, z: -194 },
          { x: 318, z: 316 },
          { x: -190, z: 316 },
        ],
      },
    ],
  };
}
function pieces(map: VectorMap, page = observer) {
  const { prepared, issues } = prepareMap(map);
  if (!prepared) throw new Error(JSON.stringify(issues));
  const crop = prepared.forPage(page),
    surface = surfaceFor(crop);
  return streets(
    {
      bounds: pageBounds(page),
      map: crop,
      contextAt: prepared.contextAt,
      ...(prepared.landUseCovers && { landUseCovers: prepared.landUseCovers }),
      ...(prepared.protectedLand && { protectedLand: prepared.protectedLand }),
      reservations: caveReservations(crop, surface),
    },
    surface,
  ).pieces;
}
function world(r: RoadPiece, x: number, z: number): XZ {
  return {
    x: r.at.x + Math.cos(r.yaw) * x + Math.sin(r.yaw) * z,
    z: r.at.z - Math.sin(r.yaw) * x + Math.cos(r.yaw) * z,
  };
}
function strip(
  r: RoadPiece,
  id: string,
  from: number,
  to: number,
  context: Context,
  length = 110,
): Area {
  return {
    id,
    context,
    kind: "area",
    role: "context",
    points: [
      world(r, from, -length),
      world(r, to, -length),
      world(r, to, length),
      world(r, from, length),
    ],
  };
}
// Select a real existing street by physical class; no production fixture ID or privileged seed.
function witness(map: VectorMap, width: number) {
  const list = pieces(map)
    .filter((p) => {
      const l = p.route.links[0],
        w = l?.walks;
      return (
        p.classId === "road" &&
        p.route.links.length === 1 &&
        !p.route.tram?.length &&
        l?.width === width &&
        w &&
        (width === 4.8 ? Math.min(...w) === 0 && Math.max(...w) > 0 : Math.min(...w) > 1) &&
        p.route.nodes.length === 2 &&
        Math.hypot(p.at.x - 55, p.at.z - 48) < 120
      );
    })
    .sort((a, b) => Math.hypot(a.at.x - 55, a.at.z - 48) - Math.hypot(b.at.x - 55, b.at.z - 48));
  if (!list[0]) throw Error("No suitable native local street");
  return list[0];
}
function zoned(map: VectorMap, r: RoadPiece, homeSide: -1 | 1, use: "service" | "industrial") {
  return {
    ...map,
    features: [
      ...map.features,
      strip(r, "homes", homeSide * 0.12, homeSide * 20, { landUse: "residential" }),
      strip(r, "yard", -homeSide * 0.12, -homeSide * 20, { landUse: use }),
    ],
  };
}
function installed(map: VectorMap, r: RoadPiece, at?: Page) {
  const found = pieces(map, at).find((p) => p.id === r.id);
  if (!found || !found.route.links[0]?.walks) throw Error("Lost surveyed road");
  return found.route.links[0];
}

it("puts the existing narrow-lane footway on the housing bank; a broad road retains a work-side landing", async () => {
  for (const [seed, role, width, use] of [
    [138, "settlement", 4.8, "service"],
    [176, "city", 8.8, "industrial"],
  ] as const) {
    const map = drawing(seed, role),
      r = witness(map, width),
      base = allocate(installed(map, r));
    const page = owner(r.at),
      neighbour = { x: page.x - 1, z: page.z };
    for (const home of [-1, 1] as const) {
      const m = zoned(map, r, home, use),
        link = installed(m, r, page),
        walks = link.walks!;
      expect(link).toEqual(installed(m, r, neighbour));
      const section = allocate(link);
      expect(section.laneWidth).toBeCloseTo(base.laneWidth, 10);
      expect(section.lanes).toBe(base.lanes);
      expect(section.shoulder).toBe(base.shoulder);
      const h = home === -1 ? 0 : 1,
        w = home === -1 ? 1 : 0;
      expect(link.width).toBe(width);
      expect(walks[h]).toBeGreaterThan(walks[w]);
      if (width === 4.8) expect(walks[w]).toBe(0);
      else expect(walks[w]).toBe(1.35);
      const app = openVectorGeneration(m),
        emitted = await app.page({ page, lod: 1 });
      const road = emitted.instances.find((i) => i.id === r.id);
      if (!road) throw Error("Street is not in the native generator output");
      const lo = { x: Math.floor((r.at.x - 64) / 8) * 8, z: Math.floor((r.at.z - 64) / 8) * 8 };
      const contacts = new SurfaceGrid({ min: lo, max: { x: lo.x + 128, z: lo.z + 128 } });
      for (const mesh of road.meshes) Array.from(contacts.add(road, mesh));
      for (const z of [-3, 0, 3])
        for (let i = 0; i < 41; i++) {
          const x = width * ((i + 0.5) / 41 - 0.5);
          if (
            Math.min(Math.abs(x + width / 2 - walks[0]), Math.abs(width / 2 - x - walks[1])) < 0.02
          )
            continue;
          const at = world(r, x, z),
            result = contacts.sample(at.x, at.z);
          expect(result?.kind).toBe(
            x < walks[0] - width / 2 || x > width / 2 - walks[1] ? "walk" : "road",
          );
        }
    }
  }
}, 45000);

it("does not mistake a clipped depot corner for a full bank or override explicit pedestrian controls and other regions", () => {
  const map = drawing(176, "city"),
    r = witness(map, 8.8),
    home = -1 as const;
  const full = zoned(map, r, home, "industrial");
  const noFront = {
    ...map,
    features: [
      ...map.features,
      strip(r, "homes", -20, -0.12, { landUse: "residential" }),
      strip(r, "corner", 0.12, 20, { landUse: "industrial" }, 3),
    ],
  };
  expect(installed(noFront, r).walks).toEqual(installed(map, r).walks);
  for (const context of [
    { region: "american" },
    { walkRightDemand: 0 },
    { walkLeftDemand: 0.07 },
    { urbanRelief: 0, walkRightDemand: 0.83 },
  ] as const) {
    const control = { ...map, context: { ...map.context, ...context } };
    const candidate = { ...full, context: control.context };
    expect(installed(candidate, r).walks).toEqual(installed(control, r).walks);
  }
  const manual = {
    kind: "line",
    role: "road",
    id: "drawn",
    width: 6.4,
    points: [
      { x: 30, z: 21 },
      { x: 118, z: 21 },
    ],
  } as const;
  const direct: VectorMap = { ...map, features: [manual] };
  const author = pieces(direct).find((p) => p.source === manual.id && p.classId === "road");
  if (!author) throw Error("Missing authored road");
  const changed = pieces(zoned(direct, author, 1, "service")).find((p) => p.id === author.id);
  expect(changed?.route).toEqual(author.route);
});
