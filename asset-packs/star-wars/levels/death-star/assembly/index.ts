import { buildStationModule, type StationKind, type StationEdits } from "../station";
import { stationFinish } from "../shared/finish";
import { schema, surface, hands, type Detail } from "../shared/casting";
import { buildFlightBay, glazing } from "../hangar";
import { buildFlightOverlook } from "../overlook";
import { buildLightGallery, buildWellInsert } from "../channel";
import { agree, Junctions, positioned } from "./junctions";

export const deckProfile = schema({
  ...surface,
  depth: glazing.depth,
  window: glazing.window,
  glassHeight: glazing.glassHeight,
  sill: glazing.sill,
  panes: glazing.panes,
  width: [46, 60, 0.5, 52, "Bay span (m)", "Structure"],
  upper: [6.4, 8.4, 0.1, 7.2, "Observation deck (m)", "Sightline"],
  height: [17, 26, 0.5, 20, "Bay headroom (m)", "Structure"],
  bridges: [1, 5, 1, 3, "Suspension gantries", "Rigging"],
  seats: [1, 4, 1, 3, "Saddles per gantry", "Rigging"],
  platform: [true, "Inspection platforms", "Deck"],
  size: [5, 10, 0.25, 7, "Inspection span (m)", "Deck"],
  radius: [0.14, 0.68, 0.01, 0.4, "Bright radius (m)", "Glow"],
  haze: [1.1, 2.6, 0.05, 2.25, "Halo radius multiplier", "Glow"],
  rings: [8, 18, 1, 16, "Collars per run", "Glow"],
  cells: [2, 6, 1, 4, "Wall lamp lenses", "Corridors"],
  lamps: [1, 4, 1, 2, "Light banks per wall", "Corridors"],
  pitch: [1.8, 4, 0.1, 3, "Wall panel rhythm (m)", "Corridors"],
  pattern: [0, 65535, 1, 932, "Cassette pattern seed", "Corridors"],
});
type Layout = ReturnType<typeof deckProfile.resolve>;

/** A level, not a baked mesh or an assertion about canonical deck plans.
 * The two wings repeat a reflected sequence of square, stair and side-port
 * modules. Longitudinal edits propagate to the glazing and rear door tees.
 * Every placement is then checked against all real attached children. */
export async function buildDeathStarDeck(lod: Detail = 1, edits: Partial<Layout> = {}) {
  const c = deckProfile.resolve(lod, edits);
  const {
    steel,
    enamel,
    deck,
    accent,
    wear,
    polish,
    intensity,
    depth,
    window,
    glassHeight,
    sill,
    panes,
    upper,
    width,
    height,
    bridges,
    seats,
    platform,
    size,
    rings,
    radius,
    haze,
    cells,
    lamps,
    pitch,
  } = c;
  const paint = stationFinish(lod),
    style = { steel, enamel, deck, accent, wear, polish, intensity };
  const graph = new Junctions();
  // Identical rigid instances share source pixels, local contacts, UVs and
  // triangle indices. The transform and the semantic namespace stay unique.
  const modules = new Map<string, Awaited<ReturnType<typeof buildStationModule>>>();
  async function place(
    id: string,
    kind: StationKind,
    x: number,
    y: number,
    z: number,
    yaw: number,
    edits: StationEdits,
  ) {
    const token = JSON.stringify([kind, edits]);
    let m = modules.get(token);
    if (!m) {
      m = await buildStationModule(
        kind,
        lod,
        { ...style, pitch, cells, lamps, seed: c.pattern, ...edits },
        paint,
      );
      modules.set(token, m);
    }
    graph.add(id, m, m.plan.ports, [x, y, z], yaw);
    return m.plan;
  }
  const hall = await place("well", "shaft", 0, 0, 0, 0, { channel: true });
  const insert = await buildWellInsert(lod, c, paint, hall.x);
  graph.add("insert", insert, [], [0, -10, 0]);
  // One intentional external threshold; every other walking socket is paired.
  await place("arrival", "corridor", -18, 0, -11, 0, { depth: 16 });
  const tracks = [],
    views = [];
  for (const s of hands) {
    const west = s > 0,
      side = west ? "east" : "west",
      out = (s * Math.PI) / 2,
      branch = { left: west, right: !west },
      stop = { forward: false };
    const fit = (
      name: string,
      kind: StationKind,
      x: number,
      y: number,
      z: number,
      yaw: number,
      params: StationEdits,
    ) => place(side + "." + name, kind, s * x, y, z, yaw, params);
    await fit("hub", "corridor", 18, 0, 0, out, { depth: 8, left: !west });
    await fit("operations", "operations", 30, 0, 0, out, { left: true, right: true });
    await fit("briefing", "briefing", 30, 0, -16, Math.PI, stop);
    await fit("control", "control", 30, 0, 16, 0, stop);
    await fit("spine", "spine", 48, 0, 0, out, { depth: 20, left: true, right: true });
    await fit("instrument", "instrument", 48, 0, 11, 0, stop);

    // Two real descending flights put the service landing below the
    // pedestrian floor. The lower elbows leave the upper rooms untouched.
    await fit("flightA", "stair", 48, -7.2, -12, 0, { depth: 18, rise: 7.2 });
    await fit("flightB", "stair", 48, -11.7, -27, 0, { depth: 12, rise: 4.5 });
    await fit("landing", "corridor", 48, -11.7, -36, Math.PI, { depth: 6, ...branch, ...stop });
    await fit("return", "spine", 64, -11.7, -36, out, { depth: 26 });
    await fit("turn", "corridor", 80, -11.7, -36, out, { depth: 6, ...branch, ...stop });
    await fit("service", "service", 80, -11.7, -25, 0, {});
    await fit("access", "corridor", 80, -11.7, -11.5, 0, { depth: 11 });
    const span = 2 * (80 - hall.x);
    const channel = await buildLightGallery(
      lod,
      { ...style, rings, radius, haze, span, east: west, stations: 24 },
      paint,
    );
    const seat = graph.add(side + ".field", channel, channel.sockets, [s * 80, -11.7, 0]);
    const opening = hall.windows.find((p) => p.normal[0] === s);
    if (!opening) throw RangeError("Missing Hall 1 optical cut");
    agree(positioned(channel.at, seat), opening.at, "service aperture");
    tracks.push({
      id: side + ".field",
      inside: opening.at,
      outside: positioned([-channel.at[0], channel.at[1], 0], seat),
    });

    // The observation room climbs independently of the paired, level
    // hangar doors. No hidden ladder or doorway through its transparent seat.
    await fit("junction", "corridor", 64, 0, 0, out, { depth: 12, ...branch });
    await fit("rise", "stair", 64, 0, 13, 0, { depth: 20, rise: upper });
    const sight = { ...style, depth, window, glassHeight, sill, panes, west };
    const bay = await buildFlightBay(
      lod,
      { ...sight, width, height, upper, bridges, seats, platform, size },
      paint,
    );
    const deckView = await buildFlightOverlook(lod, sight, paint, true);
    const front = 23 + depth / 2,
      centre = 67 + width / 2;
    const high = graph.add(side + ".lookout", deckView, deckView.sockets, [s * 64, upper, front]);
    const main = graph.add(side + ".bay", bay, bay.sockets, [s * centre, 0, front]);
    const at = positioned(bay.window, main);
    agree(positioned(deckView.window, high), at, "observation window");
    views.push({ at, bay: main.position, gallery: high.position });
    const len = centre - 6 - 70;
    await fit("approach", "corridor", 70 + len / 2, 0, 0, out, { depth: len });
    for (const k of hands) {
      const x = centre + 3 * k,
        n = k > 0 ? "outer" : "inner";
      await fit(n + "Jamb", "corridor", x, 0, 0, out, { depth: 6, ...branch, forward: k < 0 });
      await fit(n + "Door", "spine", x, 0, 13, 0, { depth: 20 });
    }
  }
  const model = graph.finish(lod, c.cutaway);
  return {
    ...model,
    tracks,
    views,
    c,
    facts: {
      LOD: lod,
      Modules: model.occurrences.length,
      "Joined thresholds": model.seams.length,
      Entry: model.entry.room,
      "Intact triangles": model.triangles,
      "Intact draws": model.complete.length,
      "Mesh bytes": model.bytes,
      "Shared images": new Set(
        model.complete.flatMap((m) => (m.surfaceMap ? [m.surfaceMap.rgba.buffer] : [])),
      ).size,
      "Contact faces": model.contact.length / 9,
      "Observation decks": views.length,
      "Upper level (m)": upper,
      "Suspension sockets": 2 * bridges * seats,
    },
  };
}
