import { addBridge, bridgePalette, type BridgeStructure } from "@scenurgy/routes-pack/bridges";
import {
  offset,
  routePort,
  type Point,
  type RoutePort,
  type RoutePath,
} from "@scenurgy/routes-pack/core";
import { RouteSkin } from "@scenurgy/routes-pack/core/skin";
import type { Lod } from "../contracts";
import type { RouteSpec } from "./types";

/** @param center - An outward-facing mouth of the reserved corridor.
 * @returns Two streetcar ports, on the actual running heads. Do not
 * advertise through-heavy-rail compatibility: these are the centre
 * pitches used by the city's embedded tram and depot stock. */
function tracks(center: RoutePort): RoutePort[] {
  return [-1, 1].map((dir) => ({
    ...center,
    id: center.id + (dir < 0 ? ".in" : ".out"),
    center: offset(center, dir * 1.54, 0.033),
    surface: "tram",
    width: 2.72,
    profile: { headPitch: 1.435 },
  }));
}

/** @param route - Only the dry hub, where streetcars change back to street running.
 * @param ports - Native socket set including sidewalks and unrelated streets.
 * @returns No motor outlet in the direction of the reservation. Keep the
 * last piece of shared paving inside the intersection for cross traffic. */
export function hubOutlets(route: RouteSpec, ports: RoutePort[]) {
  const ends = new Set(
    route.links.flatMap((e, i) => (e.transitOnly ? ["link.e" + String(i) + ".end"] : [])),
  );
  if (!ends.size) return ports;
  return ports.flatMap((p) => (p.surface === "road" && ends.has(p.id) ? tracks(p) : [p]));
}

/** @param route - One straight dry approach or one complete over-water slab.
 * @param lod - Native support detail. @param signal - Cancellation fence.
 * @returns Structural members, contact witnesses and pedestrian + rail
 * sockets only. The slab is not a driveable asphalt layer. Leave track
 * heads, sleepers, return wires and masts to the shared service builder. */
export function railDeck(route: RouteSpec, lod: Lod, signal?: AbortSignal) {
  const link = route.links[0],
    track = route.tram?.[0];
  const a = route.nodes[0],
    b = route.nodes[1];
  if (
    !a ||
    !b ||
    !link?.transitOnly ||
    route.nodes.length !== 2 ||
    route.links.length !== 1 ||
    link.from !== 0 ||
    link.to !== 1 ||
    !track?.reserved ||
    track.height ||
    route.tram?.length !== 1 ||
    link.bend ||
    link.use ||
    a.y ||
    a.x ||
    b.y ||
    b.x ||
    b.z <= a.z ||
    Math.abs(a.z + b.z) > 1e-6 ||
    link.width !== track.width ||
    link.width < 11.5 ||
    Math.abs(Math.abs(track.a.z) + a.z) > 1e-6 ||
    track.a.z !== -track.b.z ||
    track.a.x ||
    track.b.x
  )
    throw Error("Invalid segregated tram section");
  const path: RoutePath = { origin: [0, 0, a.z], length: b.z - a.z };
  const deck = link.deck;
  const structure: BridgeStructure = {
    depth: deck ? 0.4 : 0.2,
    girderCount: deck ? 4 : 0,
    girderDepth: deck ? 0.75 : 0,
    piers: deck?.piers ?? 0,
    pierWidth: 1.1,
    shaftSpread: 0.5,
    footY: deck?.baseY ?? -16,
    railHeight: deck ? 1.2 : 0,
    railRows: deck ? 3 : 0,
    panelLength: 4,
    member: 0.13,
    deckColor: 0x665e55,
    frameColor: 0x40565e,
    trimColor: 0x9ea999,
  };
  const skin = new RouteSkin("network", lod, {
    ...bridgePalette(structure),
    walk: { color: 0xb9b7af, substance: "concrete" },
  });
  addBridge(skin, "tram", path, link.width, structure);
  const half = link.width / 2;
  const ports: RoutePort[] = [];
  for (const end of ["start", "end"] as const) {
    const center = routePort(path, end, link.width, "deck");
    ports.push(...tracks(center));
    for (const dir of [-1, 1]) {
      ports.push({
        ...center,
        id: end + (dir < 0 ? ".left" : ".right"),
        surface: "walk",
        center: offset(center, dir * (half - 1), 0.15),
        width: 2,
        profile: {},
      });
    }
  }
  // The two 2 m walks meet the native approach curbs at +15 cm. No
  // contact sheet bridges the gap between walks as a driveable lane.
  for (const dir of [-1, 1]) {
    const id = dir < 0 ? "walk.left" : "walk.right";
    const point = (right: number, y: number, z: number): Point => [dir * (half - 1) + right, y, z];
    skin.quad(
      id,
      "walk",
      point(-1, 0.15, a.z),
      point(-1, 0.15, b.z),
      point(1, 0.15, b.z),
      point(1, 0.15, a.z),
      true,
    );
    for (const x of [-1, 1]) {
      const start = x > 0 ? a.z : b.z,
        end = -start;
      skin.quad(
        id + ".curb",
        "walk",
        point(x, 0, start),
        point(x, 0.15, start),
        point(x, 0.15, end),
        point(x, 0, end),
        true,
      );
    }
  }
  return { ...skin.project(signal), ports, joins: 0, gaps: [], grade: 0 };
}
